"""Full dataset auditing, Parquet causal feature compilation, and bounded Supabase slice ingestion."""

from __future__ import annotations

import csv
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
import gc
import hashlib
import json
import logging
from pathlib import Path
import time
from typing import Any
from uuid import UUID

import asyncpg
import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from app.ml.features import (
    FEATURE_OUTPUT_FLOAT32_COLS,
    FEATURE_OUTPUT_STR_COLS,
    CausalFeatureState,
)
from app.ml.preprocessing import estimate_train_fx_rates
from app.ml.schema import (
    NORMALIZED_COLUMNS,
    bucket_currency,
    make_canonical_account,
    make_tx_external_id,
    parse_pattern_typology,
    validate_raw_csv_header,
)

logger = logging.getLogger(__name__)


@dataclass
class DatasetAuditResult:
    raw_sha256: str
    raw_file_size_bytes: int
    raw_total_rows: int
    cleaned_rows: int
    dropped_invalid_rows: int
    exact_duplicate_rows: int
    non_monotonic_raw_transitions: int
    missing_values: dict[str, int]
    invalid_amount_rows: int
    timestamp_parse_failures: int
    illicit_count: int
    illicit_rate: float
    self_loop_count: int
    cross_bank_count: int
    cross_currency_count: int
    unique_banks: int
    unique_accounts: int
    currency_counts: dict[str, int]
    payment_format_counts: dict[str, int]
    min_timestamp_iso: str
    max_timestamp_iso: str
    train_cutoff_ts_iso: str
    val_cutoff_ts_iso: str
    split_counts: dict[str, dict[str, int]]
    fx_table: dict[str, float]
    median_hist_usd: float
    median_interarrival_secs: float
    typology_counts: dict[str, int]
    build_seconds: float


def compute_file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(8 * 1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def parse_patterns_file(patterns_path: Path | None) -> dict[tuple[str, str, str, str, str], str]:
    """Parse IBM AML HI-Small_Patterns.txt into an exact transaction typology lookup."""
    lookup: dict[tuple[str, str, str, str, str], str] = {}
    if patterns_path is None or not patterns_path.exists():
        return lookup

    current_typology: str | None = None
    with patterns_path.open("r", encoding="utf-8", errors="replace") as f:
        for raw_line in f:
            line = raw_line.strip()
            if not line:
                continue
            started = parse_pattern_typology(line)
            if started is not None:
                current_typology = started
                continue
            if line.startswith("END LAUNDERING ATTEMPT"):
                current_typology = None
                continue
            if current_typology is None:
                continue
            parts = [p.strip() for p in line.split(",")]
            if len(parts) < 11:
                continue
            ts_raw = parts[0]
            c_from = make_canonical_account(parts[1], parts[2])
            c_to = make_canonical_account(parts[3], parts[4])
            amt_paid_str = f"{float(parts[7]):.2f}"
            pay_cur = parts[8]
            lookup[(ts_raw, c_from, c_to, amt_paid_str, pay_cur)] = current_typology
    return lookup


def parse_accounts_metadata(accounts_path: Path | None) -> dict[str, dict[str, str]]:
    """Load HI-Small_accounts.csv mapping canonical_account_id -> {bank_name, entity_name}."""
    meta: dict[str, dict[str, str]] = {}
    if accounts_path is None or not accounts_path.exists():
        return meta

    with accounts_path.open("r", encoding="utf-8", errors="replace", newline="") as f:
        reader = csv.reader(f)
        header = next(reader, None)
        if not header or len(header) < 5:
            return meta
        for row in reader:
            if len(row) < 5:
                continue
            bank_name = row[0].strip()
            bank_id = row[1].strip()
            acct_num = row[2].strip()
            entity_name = row[4].strip()
            # Keep exact bank_code matching HI-Small_Trans (which often uses zero-padded codes)
            # Match both exact bank_id and numeric stripped variant in lookup
            meta[f"{bank_id}:{acct_num}"] = {
                "bank_name": bank_name,
                "entity_name": entity_name,
            }
            meta[f"RAW:{acct_num}"] = {
                "bank_name": bank_name,
                "entity_name": entity_name,
            }
    return meta


def _parse_timestamps_utc(ts_series: pd.Series) -> pd.Series:
    dt = pd.to_datetime(ts_series, format="%Y/%m/%d %H:%M", utc=True, errors="coerce")
    if dt.isna().any():
        # Support ISO timestamps if user supplies a custom dataset
        mask = dt.isna()
        dt.loc[mask] = pd.to_datetime(ts_series.loc[mask], utc=True, errors="coerce")
    return dt


def build_feature_parquet_from_csv(
    csv_path: Path,
    parquet_out: Path,
    manifest_out: Path,
    *,
    patterns_path: Path | None = None,
    dataset_key: str = "hi_small_v1",
    known_sha256: str | None = None,
    row_group_size: int = 500_000,
) -> DatasetAuditResult:
    """Validate raw CSV, compute causal features & splits, and persist compressed Parquet."""
    t0 = time.perf_counter()
    parquet_out.parent.mkdir(parents=True, exist_ok=True)
    manifest_out.parent.mkdir(parents=True, exist_ok=True)

    with csv_path.open("r", encoding="utf-8", newline="") as f:
        raw_header = next(csv.reader(f))
    validate_raw_csv_header(raw_header)

    raw_sha = known_sha256 or compute_file_sha256(csv_path)
    raw_size = csv_path.stat().st_size

    dtypes = {
        "tx_timestamp_str": "string",
        "from_bank_code": "string",
        "from_account_raw": "string",
        "to_bank_code": "string",
        "to_account_raw": "string",
        "amount_received": "float64",
        "receiving_currency": "string",
        "amount_paid": "float64",
        "payment_currency": "string",
        "payment_format": "string",
        "is_laundering": "int8",
    }

    df = pd.read_csv(
        csv_path,
        header=0,
        names=NORMALIZED_COLUMNS,
        dtype=dtypes,
        engine="c",
    )
    raw_total_rows = int(len(df))
    missing_values = {col: int(df[col].isna().sum()) for col in df.columns}
    exact_dups = int(df.duplicated().sum())
    df["source_row_index"] = np.arange(raw_total_rows, dtype=np.int64)

    dt = _parse_timestamps_utc(df["tx_timestamp_str"])
    ts_failures = int(dt.isna().sum())
    invalid_amt_mask = (
        df["amount_paid"].isna()
        | df["amount_received"].isna()
        | (df["amount_paid"] <= 0)
        | (df["amount_received"] <= 0)
    )
    invalid_amt_count = int(invalid_amt_mask.sum())

    # Raw non-monotonic transition count prior to sorting (explicit unit='s' handles Pandas 2/3 [ns] vs [us])
    valid_ts_sec = dt.dropna().dt.as_unit("s").astype("int64").to_numpy()
    non_mono_raw = int(np.sum(np.diff(valid_ts_sec) < 0)) if len(valid_ts_sec) > 1 else 0

    keep_mask = (~dt.isna()) & (~invalid_amt_mask) & (~df["from_account_raw"].isna()) & (~df["to_account_raw"].isna())
    dropped = int((~keep_mask).sum())
    if dropped > 0:
        df = df.loc[keep_mask].copy()
        dt = dt.loc[keep_mask]

    df["ts_sec"] = dt.dt.as_unit("s").astype("int64")
    df["hour"] = dt.dt.hour.astype(np.int16)
    df["dow"] = dt.dt.dayofweek.astype(np.int16)

    # Canonical account IDs
    from_banks = df["from_bank_code"].astype(str).str.strip()
    from_accts = df["from_account_raw"].astype(str).str.strip()
    to_banks = df["to_bank_code"].astype(str).str.strip()
    to_accts = df["to_account_raw"].astype(str).str.strip()

    df["from_bank_code"] = from_banks
    df["to_bank_code"] = to_banks
    df["canonical_from"] = (from_banks + ":" + from_accts).astype("string")
    df["canonical_to"] = (to_banks + ":" + to_accts).astype("string")

    # Deterministic stable chronological sort
    df.sort_values(by=["ts_sec", "source_row_index"], kind="mergesort", inplace=True)
    df.reset_index(drop=True, inplace=True)
    n_rows = int(len(df))

    # Strict 60% / 20% / 20% chronological partition
    train_end = int(n_rows * 0.60)
    val_end = int(n_rows * 0.80)
    splits = np.empty(n_rows, dtype=object)
    splits[:train_end] = "train"
    splits[train_end:val_end] = "validation"
    splits[val_end:] = "test"
    df["split"] = splits

    # Train-only FX estimation & median anchors (zero Val/Test leakage)
    train_slice = df.iloc[:train_end]
    fx_table = estimate_train_fx_rates(train_slice)

    train_paid_usd = train_slice["amount_paid"].to_numpy(dtype=np.float64) * np.array(
        [fx_table.get(str(c), 1.0) for c in train_slice["payment_currency"]],
        dtype=np.float64,
    )
    median_hist_usd = float(np.median(train_paid_usd)) if len(train_paid_usd) > 0 else 2300.0
    train_ts_diffs = np.diff(train_slice["ts_sec"].to_numpy(dtype=np.int64))
    pos_diffs = train_ts_diffs[train_ts_diffs > 0]
    median_interarrival = float(np.median(pos_diffs)) if len(pos_diffs) > 0 else 3600.0
    median_interarrival = max(60.0, median_interarrival)

    # Typology lookup from Patterns.txt
    pattern_lookup = parse_patterns_file(patterns_path)

    # Audit aggregates across full cleaned dataset
    illicit_arr = df["is_laundering"].to_numpy(dtype=np.int8)
    illicit_total = int(illicit_arr.sum())
    self_loop_count = int((df["canonical_from"] == df["canonical_to"]).sum())
    cross_bank_count = int((df["from_bank_code"] != df["to_bank_code"]).sum())
    cross_currency_count = int((df["payment_currency"] != df["receiving_currency"]).sum())
    unique_banks = int(pd.concat([df["from_bank_code"], df["to_bank_code"]]).nunique())
    unique_accounts = int(pd.concat([df["canonical_from"], df["canonical_to"]]).nunique())
    currency_counts = {str(k): int(v) for k, v in df["payment_currency"].value_counts().items()}
    format_counts = {str(k): int(v) for k, v in df["payment_format"].value_counts().items()}

    split_counts: dict[str, dict[str, int]] = {}
    for sname, s0, s1 in [("train", 0, train_end), ("validation", train_end, val_end), ("test", val_end, n_rows)]:
        sub_y = illicit_arr[s0:s1]
        split_counts[sname] = {
            "total": int(s1 - s0),
            "normal": int((sub_y == 0).sum()),
            "illicit": int((sub_y == 1).sum()),
        }

    source_row_arr = df["source_row_index"].to_numpy(dtype=np.int64)
    ts_arr = df["ts_sec"].to_numpy(dtype=np.int64)
    hour_arr = df["hour"].to_numpy(dtype=np.int16)
    dow_arr = df["dow"].to_numpy(dtype=np.int16)
    ap_arr = df["amount_paid"].to_numpy(dtype=np.float64)
    ar_arr = df["amount_received"].to_numpy(dtype=np.float64)

    ts_list = ts_arr.tolist()
    hour_list = hour_arr.tolist()
    dow_list = dow_arr.tolist()
    cfrom_list = df["canonical_from"].astype(str).tolist()
    cto_list = df["canonical_to"].astype(str).tolist()
    fbank_list = df["from_bank_code"].astype(str).tolist()
    tbank_list = df["to_bank_code"].astype(str).tolist()
    facct_list = df["from_account_raw"].astype(str).tolist()
    tacct_list = df["to_account_raw"].astype(str).tolist()
    ap_list = ap_arr.tolist()
    ar_list = ar_arr.tolist()
    pcur_list = df["payment_currency"].astype(str).tolist()
    rcur_list = df["receiving_currency"].astype(str).tolist()
    pfmt_list = df["payment_format"].astype(str).tolist()
    tsraw_list = df["tx_timestamp_str"].astype(str).tolist()
    split_list = splits.tolist()

    min_ts_sec = int(ts_arr[0])
    max_ts_sec = int(ts_arr[-1])
    train_cut_sec = int(ts_arr[max(0, train_end - 1)])
    val_cut_sec = int(ts_arr[max(0, val_end - 1)])

    # Free entire Pandas DataFrame (~2 GB) BEFORE causal graph & feature loop starts!
    del (
        df,
        dt,
        train_slice,
        train_paid_usd,
        train_ts_diffs,
        pos_diffs,
        from_banks,
        from_accts,
        to_banks,
        to_accts,
        splits,
        hour_arr,
        dow_arr,
    )
    gc.collect()

    feat_col_names = list(FEATURE_OUTPUT_FLOAT32_COLS)
    typology_counts: dict[str, int] = {}

    # Explicit fixed Arrow schema guarantees uniform chunk types across row groups
    schema_fields = [
        pa.field("causal_index", pa.int64()),
        pa.field("source_row_index", pa.int64()),
        pa.field("tx_timestamp_str", pa.string()),
        pa.field("ts_sec", pa.int64()),
        pa.field("split", pa.string()),
        pa.field("canonical_from", pa.string()),
        pa.field("canonical_to", pa.string()),
        pa.field("from_bank_code", pa.string()),
        pa.field("to_bank_code", pa.string()),
        pa.field("from_account_raw", pa.string()),
        pa.field("to_account_raw", pa.string()),
        pa.field("amount_paid", pa.float64()),
        pa.field("amount_received", pa.float64()),
        pa.field("amount_paid_usd", pa.float64()),
        pa.field("amount_received_usd", pa.float64()),
        pa.field("payment_currency", pa.string()),
        pa.field("receiving_currency", pa.string()),
        pa.field("payment_format", pa.string()),
        pa.field("payment_currency_bucket", pa.string()),
        pa.field("is_laundering", pa.int8()),
        pa.field("typology", pa.string()),
    ]
    for col in feat_col_names:
        schema_fields.append(pa.field(col, pa.float32()))
    arrow_schema = pa.schema(schema_fields)

    causal_state = CausalFeatureState(
        fx_table=fx_table,
        median_hist_usd=median_hist_usd,
        median_interarrival_secs=median_interarrival,
        snapshot_interval_secs=24 * 3600,
    )

    logger.info(
        "Running single memory-bounded causal feature pass across %d rows (row_group=%d)...",
        n_rows,
        row_group_size,
    )
    extract_fn = causal_state.extract_and_update

    with pq.ParquetWriter(parquet_out, arrow_schema, compression="zstd") as writer:
        for chunk_start in range(0, n_rows, row_group_size):
            chunk_end = min(chunk_start + row_group_size, n_rows)
            chunk_len = chunk_end - chunk_start

            feat_lists: list[list[float]] = [[] for _ in feat_col_names]
            paid_usd_list: list[float] = []
            recv_usd_list: list[float] = []
            typ_chunk: list[str | None] = [None] * chunk_len

            gc_was_enabled = gc.isenabled()
            gc.disable()
            try:
                for local_i, i in enumerate(range(chunk_start, chunk_end)):
                    cfrom = cfrom_list[i]
                    cto = cto_list[i]
                    ap = ap_list[i]
                    pc = pcur_list[i]
                    feats = extract_fn(
                        ts_sec=ts_list[i],
                        hour=hour_list[i],
                        dow=dow_list[i],
                        canonical_from=cfrom,
                        canonical_to=cto,
                        from_bank=fbank_list[i],
                        to_bank=tbank_list[i],
                        amount_paid=ap,
                        payment_currency=pc,
                        amount_received=ar_list[i],
                        receiving_currency=rcur_list[i],
                        payment_format=pfmt_list[i],
                    )
                    for j, col in enumerate(feat_col_names):
                        feat_lists[j].append(feats[col])
                    paid_usd_list.append(feats["_amount_paid_usd"])
                    recv_usd_list.append(feats["_amount_received_usd"])

                    if illicit_arr[i] == 1 and pattern_lookup:
                        key = (tsraw_list[i].strip(), cfrom, cto, f"{ap:.2f}", pc)
                        typ = pattern_lookup.get(key, "UNASSIGNED")
                        typ_chunk[local_i] = typ
                        typology_counts[typ] = typology_counts.get(typ, 0) + 1
            finally:
                if gc_was_enabled:
                    gc.enable()

            pcur_chunk = pcur_list[chunk_start:chunk_end]
            chunk_dict: dict[str, Any] = {
                "causal_index": np.arange(chunk_start, chunk_end, dtype=np.int64),
                "source_row_index": source_row_arr[chunk_start:chunk_end],
                "tx_timestamp_str": tsraw_list[chunk_start:chunk_end],
                "ts_sec": ts_arr[chunk_start:chunk_end],
                "split": split_list[chunk_start:chunk_end],
                "canonical_from": cfrom_list[chunk_start:chunk_end],
                "canonical_to": cto_list[chunk_start:chunk_end],
                "from_bank_code": fbank_list[chunk_start:chunk_end],
                "to_bank_code": tbank_list[chunk_start:chunk_end],
                "from_account_raw": facct_list[chunk_start:chunk_end],
                "to_account_raw": tacct_list[chunk_start:chunk_end],
                "amount_paid": ap_arr[chunk_start:chunk_end],
                "amount_received": ar_arr[chunk_start:chunk_end],
                "amount_paid_usd": np.asarray(paid_usd_list, dtype=np.float64),
                "amount_received_usd": np.asarray(recv_usd_list, dtype=np.float64),
                "payment_currency": pcur_chunk,
                "receiving_currency": rcur_list[chunk_start:chunk_end],
                "payment_format": pfmt_list[chunk_start:chunk_end],
                "payment_currency_bucket": [bucket_currency(c) for c in pcur_chunk],
                "is_laundering": illicit_arr[chunk_start:chunk_end],
                "typology": typ_chunk,
            }
            for j, col in enumerate(feat_col_names):
                chunk_dict[col] = np.asarray(feat_lists[j], dtype=np.float32)

            writer.write_table(pa.table(chunk_dict, schema=arrow_schema))
            del feat_lists, paid_usd_list, recv_usd_list, typ_chunk, chunk_dict
            logger.info(
                "Causal feature pass wrote chunk %d..%d / %d (%.1f%%)",
                chunk_start,
                chunk_end,
                n_rows,
                (chunk_end / n_rows) * 100.0,
            )

    del causal_state
    gc.collect()

    def _iso(sec: int) -> str:
        return datetime.fromtimestamp(int(sec), tz=timezone.utc).isoformat()

    build_sec = round(time.perf_counter() - t0, 2)
    audit = DatasetAuditResult(
        raw_sha256=raw_sha,
        raw_file_size_bytes=raw_size,
        raw_total_rows=raw_total_rows,
        cleaned_rows=n_rows,
        dropped_invalid_rows=dropped,
        exact_duplicate_rows=exact_dups,
        non_monotonic_raw_transitions=non_mono_raw,
        missing_values=missing_values,
        invalid_amount_rows=invalid_amt_count,
        timestamp_parse_failures=ts_failures,
        illicit_count=illicit_total,
        illicit_rate=round(illicit_total / max(1, n_rows), 6),
        self_loop_count=self_loop_count,
        cross_bank_count=cross_bank_count,
        cross_currency_count=cross_currency_count,
        unique_banks=unique_banks,
        unique_accounts=unique_accounts,
        currency_counts=currency_counts,
        payment_format_counts=format_counts,
        min_timestamp_iso=_iso(min_ts_sec),
        max_timestamp_iso=_iso(max_ts_sec),
        train_cutoff_ts_iso=_iso(train_cut_sec),
        val_cutoff_ts_iso=_iso(val_cut_sec),
        split_counts=split_counts,
        fx_table=fx_table,
        median_hist_usd=round(median_hist_usd, 4),
        median_interarrival_secs=round(median_interarrival, 2),
        typology_counts=typology_counts,
        build_seconds=build_sec,
    )

    manifest_payload = {
        "dataset_key": dataset_key,
        "source_csv": str(csv_path.name),
        "parquet_file": str(parquet_out.name),
        "audit": audit.__dict__,
    }
    manifest_out.write_text(json.dumps(manifest_payload, indent=2), encoding="utf-8")
    logger.info("Parquet feature matrix written to %s in %.2fs", parquet_out, build_sec)
    return audit


def select_operational_test_slice(
    df_meta: pd.DataFrame,
    slice_rows: int = 100_000,
) -> tuple[int, int]:
    """Select the contiguous slice inside the Test partition with richest illicit/typology coverage."""
    test_mask = df_meta["split"] == "test"
    test_indices = np.flatnonzero(test_mask.to_numpy())
    if len(test_indices) == 0:
        total = len(df_meta)
        return max(0, total - slice_rows), total

    t_start = int(test_indices[0])
    t_end = int(test_indices[-1]) + 1
    if t_end - t_start <= slice_rows:
        return t_start, t_end

    # Slide with stride 10,000 inside Test to pick richest contiguous multi-typology operational slice
    y = df_meta["is_laundering"].to_numpy(dtype=np.int32)
    best_start = t_start
    best_score = -1
    for cand_start in range(t_start, t_end - slice_rows + 1, 10_000):
        cand_end = cand_start + slice_rows
        illicit_hits = int(y[cand_start:cand_end].sum())
        if illicit_hits > best_score:
            best_score = illicit_hits
            best_start = cand_start
    return best_start, best_start + slice_rows


async def ingest_operational_slice_to_supabase(
    pool: asyncpg.Pool,
    parquet_path: Path,
    manifest_path: Path,
    *,
    owner_id: UUID,
    dataset_name: str = "IBM AML HI-Small (Operational Held-Out Slice)",
    dataset_key: str = "hi_small_v1",
    accounts_csv_path: Path | None = None,
    slice_rows: int = 100_000,
) -> dict[str, Any]:
    """Ingest metadata + a contiguous held-out operational slice into Supabase PostgreSQL."""
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    audit = manifest["audit"]

    cols = [
        "causal_index",
        "source_row_index",
        "ts_sec",
        "split",
        "canonical_from",
        "canonical_to",
        "from_bank_code",
        "to_bank_code",
        "from_account_raw",
        "to_account_raw",
        "amount_paid",
        "amount_received",
        "amount_paid_usd",
        "amount_received_usd",
        "payment_currency",
        "receiving_currency",
        "payment_format",
        "is_laundering",
        "typology",
        "sender_is_cold_start",
        "sender_amt_mean_hist_log",
        "sender_amt_zscore_hist",
        "sender_tx_count_24h",
        "sender_tx_count_7d",
        "sender_unique_receivers_7d",
        "sender_hist_out_degree",
        "sender_hist_in_degree",
        "sender_pagerank_snapshot",
    ]
    df_all = pq.read_table(parquet_path, columns=cols).to_pandas()
    s0, s1 = select_operational_test_slice(df_all, slice_rows=slice_rows)
    df_slice = df_all.iloc[s0:s1].copy()
    del df_all
    gc.collect()
    slice_illicit = int(df_slice["is_laundering"].sum())
    accounts_meta = parse_accounts_metadata(accounts_csv_path)

    min_ts = datetime.fromtimestamp(int(df_slice["ts_sec"].min()), tz=timezone.utc)
    max_ts = datetime.fromtimestamp(int(df_slice["ts_sec"].max()), tz=timezone.utc)
    train_cut = datetime.fromisoformat(audit["train_cutoff_ts_iso"])
    val_cut = datetime.fromisoformat(audit["val_cutoff_ts_iso"])

    quality_summary = {
        "dataset_key": dataset_key,
        "full_dataset_rows": audit["raw_total_rows"],
        "cleaned_rows": audit["cleaned_rows"],
        "illicit_count_full": audit["illicit_count"],
        "illicit_rate_full": audit["illicit_rate"],
        "unique_accounts_full": audit["unique_accounts"],
        "unique_banks_full": audit["unique_banks"],
        "currency_counts": audit["currency_counts"],
        "payment_format_counts": audit["payment_format_counts"],
        "split_counts": audit["split_counts"],
        "typology_counts_full": audit["typology_counts"],
        "operational_slice_causal_start": int(s0),
        "operational_slice_causal_end": int(s1),
        "operational_slice_rows": int(len(df_slice)),
        "operational_slice_illicit": slice_illicit,
        "operational_slice_split": "test_held_out",
        "fx_table": audit["fx_table"],
        "non_monotonic_raw_transitions": audit["non_monotonic_raw_transitions"],
    }

    async with pool.acquire() as conn:
        async with conn.transaction():
            # Ensure idempotency on shared dataset name
            existing_id = await conn.fetchval(
                "SELECT id FROM public.datasets WHERE sha256_hash = $1 AND source_type = 'ibm_aml_hi_small' LIMIT 1",
                audit["raw_sha256"],
            )
            await conn.execute("UPDATE public.datasets SET is_active = false WHERE is_active = true")

            if existing_id is not None:
                dataset_id = existing_id
                await conn.execute(
                    """
                    UPDATE public.datasets
                    SET name = $2, is_shared = true, parquet_manifest_path = $3,
                        file_size_bytes = $4, total_rows = $5, operational_rows = $6,
                        illicit_count = $7, validation_status = 'validated',
                        processing_status = 'processed', min_timestamp = $8,
                        max_timestamp = $9, train_cutoff_ts = $10, val_cutoff_ts = $11,
                        quality_summary = $12::jsonb, is_active = true
                    WHERE id = $1
                    """,
                    dataset_id,
                    dataset_name,
                    str(manifest_path.as_posix()),
                    int(audit["raw_file_size_bytes"]),
                    int(audit["cleaned_rows"]),
                    int(len(df_slice)),
                    int(audit["illicit_count"]),
                    min_ts,
                    max_ts,
                    train_cut,
                    val_cut,
                    json.dumps(quality_summary),
                )
            else:
                dataset_id = await conn.fetchval(
                    """
                    INSERT INTO public.datasets (
                      uploaded_by, name, source_type, is_shared, parquet_manifest_path,
                      sha256_hash, file_size_bytes, total_rows, operational_rows, illicit_count,
                      validation_status, processing_status, min_timestamp, max_timestamp,
                      train_cutoff_ts, val_cutoff_ts, quality_summary, is_active
                    )
                    VALUES (
                      $1, $2, 'ibm_aml_hi_small', true, $3,
                      $4, $5, $6, $7, $8,
                      'validated', 'processed', $9, $10,
                      $11, $12, $13::jsonb, true
                    )
                    RETURNING id
                    """,
                    owner_id,
                    dataset_name,
                    str(manifest_path.as_posix()),
                    audit["raw_sha256"],
                    int(audit["raw_file_size_bytes"]),
                    int(audit["cleaned_rows"]),
                    int(len(df_slice)),
                    int(audit["illicit_count"]),
                    min_ts,
                    max_ts,
                    train_cut,
                    val_cut,
                    json.dumps(quality_summary),
                )

            # Build connected account stats from operational slice
            acct_stats: dict[str, dict[str, Any]] = {}

            def _ensure_acct(canon: str, bank: str, raw: str) -> dict[str, Any]:
                rec = acct_stats.get(canon)
                if rec is None:
                    m = accounts_meta.get(canon) or accounts_meta.get(f"RAW:{raw}") or {}
                    rec = {
                        "canonical": canon,
                        "bank": bank,
                        "raw": raw,
                        "entity_name": m.get("entity_name"),
                        "in_tx": 0,
                        "out_tx": 0,
                        "in_usd": 0.0,
                        "out_usd": 0.0,
                        "self_loops": 0,
                        "counterparties": set(),
                        "last_ts": 0,
                        "tx_count_7d": 0,
                        "mean_log_usd": 0.0,
                        "tx_count_24h": 0,
                        "out_deg_full": 0,
                        "in_deg_full": 0,
                        "pagerank": 0.0,
                    }
                    acct_stats[canon] = rec
                return rec

            for row in df_slice.itertuples(index=False):
                f_rec = _ensure_acct(row.canonical_from, row.from_bank_code, row.from_account_raw)
                t_rec = _ensure_acct(row.canonical_to, row.to_bank_code, row.to_account_raw)
                ts_val = int(row.ts_sec)
                f_rec["out_tx"] += 1
                f_rec["out_usd"] += float(row.amount_paid_usd)
                f_rec["last_ts"] = max(f_rec["last_ts"], ts_val)
                f_rec["tx_count_7d"] = max(f_rec["tx_count_7d"], int(row.sender_tx_count_7d))
                f_rec["mean_log_usd"] = float(row.sender_amt_mean_hist_log)
                f_rec["tx_count_24h"] = max(f_rec["tx_count_24h"], int(row.sender_tx_count_24h))
                f_rec["out_deg_full"] = max(f_rec["out_deg_full"], int(row.sender_hist_out_degree))
                f_rec["in_deg_full"] = max(f_rec["in_deg_full"], int(row.sender_hist_in_degree))
                f_rec["pagerank"] = max(f_rec["pagerank"], float(row.sender_pagerank_snapshot))

                t_rec["in_tx"] += 1
                t_rec["in_usd"] += float(row.amount_received_usd)
                t_rec["last_ts"] = max(t_rec["last_ts"], ts_val)

                if row.canonical_from == row.canonical_to:
                    f_rec["self_loops"] += 1
                else:
                    f_rec["counterparties"].add(row.canonical_to)
                    t_rec["counterparties"].add(row.canonical_from)

            acct_records = []
            for rec in acct_stats.values():
                acct_records.append(
                    (
                        dataset_id,
                        rec["canonical"],
                        rec["bank"],
                        rec["raw"],
                        rec["entity_name"],
                        rec["in_tx"],
                        rec["out_tx"],
                        Decimal(f"{max(0.0, rec['in_usd']):.4f}"),
                        Decimal(f"{max(0.0, rec['out_usd']):.4f}"),
                        rec["self_loops"],
                        len(rec["counterparties"]),
                        json.dumps(
                            {
                                "tx_count_7d_peak": rec["tx_count_7d"],
                                "tx_count_24h_peak": rec["tx_count_24h"],
                                "mean_log_usd": round(rec["mean_log_usd"], 4),
                            }
                        ),
                        json.dumps(
                            {
                                "hist_out_degree": rec["out_deg_full"],
                                "hist_in_degree": rec["in_deg_full"],
                                "pagerank": round(rec["pagerank"], 6),
                            }
                        ),
                        datetime.fromtimestamp(rec["last_ts"], tz=timezone.utc),
                    )
                )

            await conn.execute(
                """
                CREATE TEMP TABLE tmp_acct_ingest (
                  dataset_id UUID,
                  canonical_account_id TEXT,
                  bank_code TEXT,
                  account_raw TEXT,
                  entity_name TEXT,
                  total_in_tx BIGINT,
                  total_out_tx BIGINT,
                  total_in_usd NUMERIC(18,4),
                  total_out_usd NUMERIC(18,4),
                  self_loop_count BIGINT,
                  unique_counterparties INTEGER,
                  behaviour_baseline JSONB,
                  graph_metrics JSONB,
                  last_tx_at TIMESTAMPTZ
                ) ON COMMIT DROP
                """
            )
            await conn.copy_records_to_table("tmp_acct_ingest", records=acct_records)
            await conn.execute(
                """
                INSERT INTO public.accounts (
                  dataset_id, canonical_account_id, bank_code, account_raw, entity_name,
                  total_in_tx, total_out_tx, total_in_usd, total_out_usd, self_loop_count,
                  unique_counterparties, behaviour_baseline, graph_metrics, last_tx_at
                )
                SELECT
                  dataset_id, canonical_account_id, bank_code, account_raw, entity_name,
                  total_in_tx, total_out_tx, total_in_usd, total_out_usd, self_loop_count,
                  unique_counterparties, behaviour_baseline, graph_metrics, last_tx_at
                FROM tmp_acct_ingest
                ON CONFLICT (dataset_id, canonical_account_id) DO UPDATE SET
                  entity_name = COALESCE(EXCLUDED.entity_name, public.accounts.entity_name),
                  total_in_tx = EXCLUDED.total_in_tx,
                  total_out_tx = EXCLUDED.total_out_tx,
                  total_in_usd = EXCLUDED.total_in_usd,
                  total_out_usd = EXCLUDED.total_out_usd,
                  self_loop_count = EXCLUDED.self_loop_count,
                  unique_counterparties = EXCLUDED.unique_counterparties,
                  behaviour_baseline = EXCLUDED.behaviour_baseline,
                  graph_metrics = EXCLUDED.graph_metrics,
                  last_tx_at = EXCLUDED.last_tx_at
                """
            )

            acct_rows = await conn.fetch(
                "SELECT id, canonical_account_id FROM public.accounts WHERE dataset_id = $1",
                dataset_id,
            )
            canon_to_uuid = {r["canonical_account_id"]: r["id"] for r in acct_rows}

            # Stage transactions and copy idempotently so re-runs never duplicate rows
            await conn.execute(
                """
                CREATE TEMP TABLE tmp_tx_ingest (
                  dataset_id UUID,
                  tx_external_id TEXT,
                  source_row_index BIGINT,
                  tx_timestamp TIMESTAMPTZ,
                  from_account_id UUID,
                  to_account_id UUID,
                  from_bank_code TEXT,
                  to_bank_code TEXT,
                  amount_received NUMERIC(18,4),
                  receiving_currency TEXT,
                  amount_paid NUMERIC(18,4),
                  payment_currency TEXT,
                  amount_paid_usd NUMERIC(18,4),
                  amount_received_usd NUMERIC(18,4),
                  payment_format TEXT,
                  is_self_loop BOOLEAN,
                  is_cross_bank BOOLEAN,
                  is_cross_currency BOOLEAN,
                  is_laundering_label BOOLEAN,
                  ingestion_source TEXT
                ) ON COMMIT DROP
                """
            )

            tx_records = []
            for row in df_slice.itertuples(index=False):
                ts_dt = datetime.fromtimestamp(int(row.ts_sec), tz=timezone.utc)
                ext_id = make_tx_external_id(
                    dataset_key,
                    int(row.source_row_index),
                    ts_dt.isoformat(),
                    str(row.canonical_from),
                    str(row.canonical_to),
                    float(row.amount_paid),
                    str(row.payment_currency),
                )
                tx_records.append(
                    (
                        dataset_id,
                        ext_id,
                        int(row.causal_index),  # monotonic operational index within dataset
                        ts_dt,
                        canon_to_uuid[row.canonical_from],
                        canon_to_uuid[row.canonical_to],
                        str(row.from_bank_code),
                        str(row.to_bank_code),
                        Decimal(f"{max(0.0001, float(row.amount_received)):.4f}"),
                        str(row.receiving_currency),
                        Decimal(f"{max(0.0001, float(row.amount_paid)):.4f}"),
                        str(row.payment_currency),
                        Decimal(f"{max(0.0001, float(row.amount_paid_usd)):.4f}"),
                        Decimal(f"{max(0.0001, float(row.amount_received_usd)):.4f}"),
                        str(row.payment_format),
                        bool(row.canonical_from == row.canonical_to),
                        bool(row.from_bank_code != row.to_bank_code),
                        bool(row.payment_currency != row.receiving_currency),
                        bool(int(row.is_laundering) == 1),
                        "dataset_slice",
                    )
                )

            await conn.copy_records_to_table("tmp_tx_ingest", records=tx_records)
            inserted_status = await conn.execute(
                """
                INSERT INTO public.transactions (
                  dataset_id, tx_external_id, source_row_index, tx_timestamp,
                  from_account_id, to_account_id, from_bank_code, to_bank_code,
                  amount_received, receiving_currency, amount_paid, payment_currency,
                  amount_paid_usd, amount_received_usd, payment_format,
                  is_self_loop, is_cross_bank, is_cross_currency, is_laundering_label,
                  ingestion_source
                )
                SELECT
                  dataset_id, tx_external_id, source_row_index, tx_timestamp,
                  from_account_id, to_account_id, from_bank_code, to_bank_code,
                  amount_received, receiving_currency, amount_paid, payment_currency,
                  amount_paid_usd, amount_received_usd, payment_format,
                  is_self_loop, is_cross_bank, is_cross_currency, is_laundering_label,
                  ingestion_source
                FROM tmp_tx_ingest
                ON CONFLICT (dataset_id, tx_external_id) DO NOTHING
                """
            )

    return {
        "dataset_id": str(dataset_id),
        "operational_rows": int(len(df_slice)),
        "accounts_upserted": len(acct_records),
        "slice_illicit": slice_illicit,
        "slice_causal_range": [int(s0), int(s1)],
        "copy_status": inserted_status,
    }
