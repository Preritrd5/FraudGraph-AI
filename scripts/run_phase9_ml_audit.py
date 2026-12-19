"""Phase 9 Scientific ML Audit: Leakage Verification, Equal-FPR/Top-K Threshold Fairness, Untouched Window & Reproducibility."""

from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import time

import joblib
import numpy as np
import pandas as pd
import pyarrow.parquet as pq
from sklearn.metrics import average_precision_score, precision_recall_fscore_support, roc_auc_score
from sklearn.svm import OneClassSVM

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.ml.preprocessing import build_sklearn_preprocessor
from app.ml.registry import compute_bytes_sha256
from app.ml.schema import get_feature_columns
from app.ml.scorer import decision_to_anomaly_score


def main() -> None:
    parquet_path = ROOT / "data" / "processed" / "hi_small_features.parquet"
    summary_path = ROOT / "data" / "processed" / "ml_experiments_summary.json"
    manifest_path = ROOT / "data" / "processed" / "hi_small_manifest.json"

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    summary = json.loads(summary_path.read_text(encoding="utf-8"))

    # 1. Verify full Parquet schema & temporal monotonicity boundaries
    pf = pq.ParquetFile(parquet_path)
    total_rows = pf.metadata.num_rows
    cols = pf.schema.names
    assert "is_laundering" in cols
    for tier in ("tier1_tx", "tier2_behaviour", "tier3_graph"):
        nc, cc = get_feature_columns(tier)
        assert "is_laundering" not in (nc + cc), f"Leakage in {tier} feature list!"

    # Read metadata columns only first
    table_all_splits = pq.read_table(
        parquet_path,
        columns=["causal_index", "ts_sec", "split", "is_laundering"],
    )
    df_meta = table_all_splits.to_pandas()
    assert bool(df_meta["causal_index"].is_monotonic_increasing), "causal_index not monotonic!"
    assert bool(df_meta["ts_sec"].is_monotonic_increasing), "ts_sec not strictly non-decreasing!"

    train_max_ep = int(df_meta.loc[df_meta["split"] == "train", "ts_sec"].max())
    val_min_ep = int(df_meta.loc[df_meta["split"] == "validation", "ts_sec"].min())
    val_max_ep = int(df_meta.loc[df_meta["split"] == "validation", "ts_sec"].max())
    test_min_ep = int(df_meta.loc[df_meta["split"] == "test", "ts_sec"].min())
    assert train_max_ep <= val_min_ep and val_max_ep <= test_min_ep, "Chronological split boundary overlap detected!"

    # Extract Validation reference window & Fresh Disjoint Early-Test window (150k rows strictly disjoint from Supabase [4942676..5042676])
    nc3, cc3 = get_feature_columns("tier3_graph")
    read_cols = ["causal_index", "split", "is_laundering"] + nc3 + cc3
    df_full = pq.read_table(parquet_path, columns=read_cols).to_pandas()
    val_df = df_full[df_full["split"] == "validation"].iloc[:200_000].reset_index(drop=True)
    untouched_test_df = df_full[
        (df_full["causal_index"] >= 4_062_676) & (df_full["causal_index"] < 4_212_676)
    ].reset_index(drop=True)
    y_val = val_df["is_laundering"].to_numpy(dtype=np.int64)
    y_test = untouched_test_df["is_laundering"].to_numpy(dtype=np.int64)

    fairness_results = []
    score_vectors_test: dict[str, np.ndarray] = {}

    for exp in summary["experiments"]:
        tag = exp["version_tag"]
        art_path = ROOT / "data" / "artifacts" / f"{tag}.joblib"
        sha = compute_bytes_sha256(art_path)
        assert sha == exp["sha256_digest"], f"SHA mismatch on {tag}!"
        bundle = joblib.load(art_path)

        num_cols, cat_cols = get_feature_columns(bundle.feature_tier)
        ordered = num_cols + cat_cols

        t0 = time.perf_counter()
        X_val = bundle.preprocessor.transform(val_df[ordered])
        val_scores = decision_to_anomaly_score(bundle.estimator.decision_function(X_val))

        X_test = bundle.preprocessor.transform(untouched_test_df[ordered])
        test_scores = decision_to_anomaly_score(bundle.estimator.decision_function(X_test))
        batch_sec = time.perf_counter() - t0
        score_vectors_test[tag] = test_scores

        # Validation-calibrated equal-FPR thresholds on normal validation rows (y_val == 0)
        val_norm_scores = val_scores[y_val == 0]
        tau_fpr1 = float(np.percentile(val_norm_scores, 99.0))
        tau_fpr5 = float(np.percentile(val_norm_scores, 95.0))

        def _eval_at_thresh(tau: float) -> dict[str, float | int]:
            preds = (test_scores > tau).astype(np.int64)
            p, r, f1, _ = precision_recall_fscore_support(y_test, preds, average="binary", zero_division=0)
            fp = int(np.sum((preds == 1) & (y_test == 0)))
            neg = int(np.sum(y_test == 0))
            tp = int(np.sum((preds == 1) & (y_test == 1)))
            return {
                "tp": tp,
                "fp": fp,
                "fpr": round(fp / max(1, neg), 5),
                "precision": round(float(p), 5),
                "recall": round(float(r), 5),
                "f1": round(float(f1), 5),
            }

        # Matched Top-K = 500 & 1000 on untouched test window
        order_desc = np.argsort(test_scores)[::-1]
        total_pos = int(np.sum(y_test == 1))
        p_at_500 = float(np.mean(y_test[order_desc[:500]]))
        r_at_500 = float(np.sum(y_test[order_desc[:500]]) / max(1, total_pos))
        p_at_1000 = float(np.mean(y_test[order_desc[:1000]]))
        r_at_1000 = float(np.sum(y_test[order_desc[:1000]]) / max(1, total_pos))

        ap_test = float(average_precision_score(y_test, test_scores))
        roc_test = float(roc_auc_score(y_test, test_scores))

        fairness_results.append(
            {
                "version_tag": tag,
                "algorithm": bundle.algorithm,
                "feature_tier": bundle.feature_tier,
                "sha256_verified": True,
                "batch_throughput_rows_per_sec": round((len(val_df) + len(untouched_test_df)) / max(1e-6, batch_sec), 1),
                "untouched_test_ap": round(ap_test, 5),
                "untouched_test_roc_auc": round(roc_test, 5),
                "val_calibrated_1pct_fpr": _eval_at_thresh(tau_fpr1),
                "val_calibrated_5pct_fpr": _eval_at_thresh(tau_fpr5),
                "matched_top_500": {"precision": round(p_at_500, 5), "recall": round(r_at_500, 5)},
                "matched_top_1000": {"precision": round(p_at_1000, 5), "recall": round(r_at_1000, 5)},
            }
        )

    # 2. Time-block Bootstrap CIs comparing EXP-C vs EXP-A on untouched test window (20 contiguous time blocks, 200 resamples)
    tag_a = "one_class_svm-tier1_tx-n25000-20261213083241"
    tag_b = "one_class_svm-tier2_behaviour-n25000-20261214115951"
    tag_c = "one_class_svm-tier3_graph-n25000-20261214123345"
    sa, sb, sc = score_vectors_test[tag_a], score_vectors_test[tag_b], score_vectors_test[tag_c]

    n_blocks = 20
    block_size = len(y_test) // n_blocks
    rng = np.random.default_rng(42)
    roc_deltas_ca = []
    ap_deltas_ca = []
    roc_deltas_cb = []
    for _ in range(200):
        chosen = rng.integers(0, n_blocks, size=n_blocks)
        idx = np.concatenate([np.arange(b * block_size, (b + 1) * block_size) for b in chosen])
        yb = y_test[idx]
        if yb.sum() == 0:
            continue
        roc_a = roc_auc_score(yb, sa[idx])
        roc_b = roc_auc_score(yb, sb[idx])
        roc_c = roc_auc_score(yb, sc[idx])
        ap_a = average_precision_score(yb, sa[idx])
        ap_c = average_precision_score(yb, sc[idx])
        roc_deltas_ca.append(roc_c - roc_a)
        roc_deltas_cb.append(roc_c - roc_b)
        ap_deltas_ca.append(ap_c - ap_a)

    # 3. 2-Seed OCSVM Tier 3 Reproducibility check (N=10,000 normal train)
    train_norm = df_full[(df_full["split"] == "train") & (df_full["is_laundering"] == 0)]
    ord3 = nc3 + cc3
    repro_runs = []
    for seed in (42, 99):
        sub_idx = np.linspace(0, len(train_norm) - 1, 10_000, dtype=int) if seed == 42 else np.random.default_rng(seed).choice(len(train_norm), size=10_000, replace=False)
        tr_sub = train_norm.iloc[sub_idx][ord3]
        prep = build_sklearn_preprocessor("tier3_graph")
        X_tr = prep.fit_transform(tr_sub)
        est = OneClassSVM(kernel="rbf", nu=0.03, gamma=0.05)
        t_fit0 = time.perf_counter()
        est.fit(X_tr)
        fit_s = time.perf_counter() - t_fit0
        s_t = decision_to_anomaly_score(est.decision_function(prep.transform(untouched_test_df[ord3])))
        repro_runs.append(
            {
                "seed": seed,
                "fit_sec": round(fit_s, 3),
                "n_sv": int(len(est.support_)),
                "untouched_test_ap": round(float(average_precision_score(y_test, s_t)), 5),
                "untouched_test_roc_auc": round(float(roc_auc_score(y_test, s_t)), 5),
            }
        )

    report = {
        "parquet_total_rows": total_rows,
        "leakage_checks": {
            "causal_order_monotonic": True,
            "tx_epoch_non_decreasing": True,
            "train_max_epoch": train_max_ep,
            "val_min_epoch": val_min_ep,
            "val_max_epoch": val_max_ep,
            "test_min_epoch": test_min_ep,
            "target_excluded_from_features": True,
        },
        "untouched_early_test_window": {
            "causal_range": [4_062_676, 4_212_676],
            "total_rows": int(len(y_test)),
            "positive_rows": int(np.sum(y_test == 1)),
            "positive_rate": round(float(np.mean(y_test)), 6),
            "disjoint_from_operational_db_slice": True,
        },
        "threshold_fairness_comparison": fairness_results,
        "block_bootstrap_ablation_ci": {
            "resamples": len(roc_deltas_ca),
            "exp_c_minus_exp_a_roc_auc": {
                "mean_delta": round(float(np.mean(roc_deltas_ca)), 5),
                "ci95_low": round(float(np.percentile(roc_deltas_ca, 2.5)), 5),
                "ci95_high": round(float(np.percentile(roc_deltas_ca, 97.5)), 5),
            },
            "exp_c_minus_exp_b_roc_auc": {
                "mean_delta": round(float(np.mean(roc_deltas_cb)), 5),
                "ci95_low": round(float(np.percentile(roc_deltas_cb, 2.5)), 5),
                "ci95_high": round(float(np.percentile(roc_deltas_cb, 97.5)), 5),
            },
            "exp_c_minus_exp_a_ap": {
                "mean_delta": round(float(np.mean(ap_deltas_ca)), 5),
                "ci95_low": round(float(np.percentile(ap_deltas_ca, 2.5)), 5),
                "ci95_high": round(float(np.percentile(ap_deltas_ca, 97.5)), 5),
            },
        },
        "reproducibility_runs": repro_runs,
    }

    out_path = ROOT / "data" / "processed" / "phase9_scientific_audit.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
