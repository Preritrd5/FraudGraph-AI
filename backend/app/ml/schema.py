"""Canonical dataset schema, positional header validation, and feature tier definitions."""

from dataclasses import dataclass
import hashlib
import re

IBM_AML_RAW_HEADER = [
    "Timestamp",
    "From Bank",
    "Account",
    "To Bank",
    "Account",
    "Amount Received",
    "Receiving Currency",
    "Amount Paid",
    "Payment Currency",
    "Payment Format",
    "Is Laundering",
]

NORMALIZED_COLUMNS = [
    "tx_timestamp_str",
    "from_bank_code",
    "from_account_raw",
    "to_bank_code",
    "to_account_raw",
    "amount_received",
    "receiving_currency",
    "amount_paid",
    "payment_currency",
    "payment_format",
    "is_laundering",
]

PAYMENT_FORMATS = (
    "ACH",
    "Bitcoin",
    "Cash",
    "Cheque",
    "Credit Card",
    "Reinvestment",
    "Wire",
)

TOP_CURRENCIES = (
    "US Dollar",
    "Euro",
    "Yuan",
    "Rupee",
    "Yen",
    "UK Pound",
    "Swiss Franc",
    "Canadian Dollar",
    "Australian Dollar",
    "Bitcoin",
)

# Fallback USD FX multipliers used ONLY if a rare currency had zero cross-currency pairs in Train
FALLBACK_FX_TO_USD: dict[str, float] = {
    "US Dollar": 1.0,
    "Euro": 1.1717,
    "UK Pound": 1.29,
    "Australian Dollar": 0.7077,
    "Canadian Dollar": 0.75,
    "Swiss Franc": 1.09,
    "Yuan": 0.149,
    "Yen": 0.0094,
    "Rupee": 0.0136,
    "Mexican Peso": 0.049,
    "Brazil Real": 0.19,
    "Saudi Riyal": 0.266,
    "Ruble": 0.013,
    "Shekel": 0.30,
    "Bitcoin": 11800.0,
}

TIER1_NUMERIC = [
    "log_amount_paid_usd",
    "log_amount_recv_usd",
    "fx_conversion_gap_ratio",
    "is_self_loop",
    "is_cross_bank",
    "is_cross_currency",
    "hour_sin",
    "hour_cos",
    "dow_sin",
    "dow_cos",
]

TIER1_CATEGORICAL = [
    "payment_format",
    "payment_currency_bucket",
]

TIER2_BEHAVIOUR_NUMERIC = [
    "sender_is_cold_start",
    "sender_tx_count_1h",
    "sender_tx_count_24h",
    "sender_tx_count_7d",
    "sender_amt_sum_24h_log",
    "sender_amt_mean_hist_log",
    "sender_amt_zscore_hist",
    "sender_amt_ratio_to_hist_log",
    "sender_secs_since_last_tx_log",
    "receiver_tx_count_24h",
    "sender_unique_receivers_7d",
    "is_new_counterparty",
    "sender_format_novelty",
    "sender_currency_novelty",
]

TIER3_GRAPH_NUMERIC = [
    "sender_hist_out_degree",
    "sender_hist_in_degree",
    "receiver_hist_in_degree",
    "receiver_hist_out_degree",
    "sender_net_flow_imbalance",
    "pair_reciprocity_flag",
    "shared_1hop_counterparties",
    "sender_ego_density_approx",
    "sender_pagerank_snapshot",
    "receiver_pagerank_snapshot",
    "same_community_snapshot",
]


def get_feature_columns(feature_tier: str) -> tuple[list[str], list[str]]:
    if feature_tier == "tier1_tx":
        return list(TIER1_NUMERIC), list(TIER1_CATEGORICAL)
    if feature_tier == "tier2_behaviour":
        return list(TIER1_NUMERIC) + list(TIER2_BEHAVIOUR_NUMERIC), list(TIER1_CATEGORICAL)
    if feature_tier == "tier3_graph":
        return (
            list(TIER1_NUMERIC) + list(TIER2_BEHAVIOUR_NUMERIC) + list(TIER3_GRAPH_NUMERIC),
            list(TIER1_CATEGORICAL),
        )
    raise ValueError(f"Unsupported feature_tier: {feature_tier}")


def make_canonical_account(bank_code: str, account_raw: str) -> str:
    return f"{bank_code.strip()}:{account_raw.strip()}"


def make_tx_external_id(
    dataset_key: str,
    source_row_index: int,
    timestamp_iso: str,
    canonical_from: str,
    canonical_to: str,
    amount_paid: float,
    payment_currency: str,
) -> str:
    raw = f"{dataset_key}|{source_row_index}|{timestamp_iso}|{canonical_from}|{canonical_to}|{amount_paid:.4f}|{payment_currency}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def validate_raw_csv_header(header: list[str]) -> None:
    clean = [h.strip() for h in header]
    if len(clean) < 10:
        raise ValueError(f"Expected at least 10 columns in transaction CSV, got {len(clean)}.")
    # Accept exact IBM AML 11-column header (with duplicate 'Account' at col 2 and 4 or 'Account.1')
    expected_prefix = ["Timestamp", "From Bank", "Account", "To Bank"]
    if clean[:4] != expected_prefix or clean[4] not in ("Account", "Account.1"):
        raise ValueError(f"Unsupported header prefix: {clean[:5]}")
    expected_tail = ["Amount Received", "Receiving Currency", "Amount Paid", "Payment Currency", "Payment Format"]
    if clean[5:10] != expected_tail:
        raise ValueError(f"Unsupported monetary/format columns: {clean[5:10]}")


@dataclass(frozen=True)
class ChronologicalSplitInfo:
    total_rows: int
    train_end_idx: int
    val_end_idx: int
    train_cutoff_ts: str
    val_cutoff_ts: str
    max_ts: str


def bucket_currency(currency: str) -> str:
    c = currency.strip()
    return c if c in TOP_CURRENCIES else "OTHER"


def parse_pattern_typology(line: str) -> str | None:
    m = re.match(r"^BEGIN LAUNDERING ATTEMPT\s*-\s*([A-Z0-9_-]+)", line.strip())
    return m.group(1) if m else None
