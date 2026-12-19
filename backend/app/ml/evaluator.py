"""Scientifically rigorous evaluation engine for imbalanced anomaly detection."""

from typing import Any
import numpy as np
import pandas as pd
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
)


def select_validation_threshold(
    y_val: np.ndarray,
    val_anomaly_scores: np.ndarray,
    target_k: int = 1000,
) -> tuple[float, dict[str, Any]]:
    """Select decision threshold strictly on Validation data.

    Optimizes Validation F1 across candidate precision-recall thresholds, with a
    sanity guard preventing degenerate thresholds that flag > 5% of validation volume.
    """
    y_true = np.asarray(y_val, dtype=int)
    scores = np.asarray(val_anomaly_scores, dtype=np.float64)
    precisions, recalls, thresholds = precision_recall_curve(y_true, scores)

    if len(thresholds) == 0:
        return float(np.percentile(scores, 99.0)), {"strategy": "p99_fallback"}

    # precision_recall_curve returns len(precisions) == len(thresholds) + 1
    p_cand = precisions[:-1]
    r_cand = recalls[:-1]
    denom = p_cand + r_cand
    with np.errstate(divide="ignore", invalid="ignore"):
        f1_cand = np.where(denom > 0, 2.0 * p_cand * r_cand / denom, 0.0)

    # Filter thresholds to reasonable operational alert rates (<= 5% flagged on validation)
    max_allowed_flagged = max(int(0.05 * len(scores)), int(y_true.sum()) * 5, 50)
    sorted_scores = np.sort(scores)[::-1]
    min_operational_tau = float(sorted_scores[min(max_allowed_flagged - 1, len(sorted_scores) - 1)])

    feasible = thresholds >= min_operational_tau
    if np.any(feasible):
        masked_f1 = np.where(feasible, f1_cand, -1.0)
        best_idx = int(np.argmax(masked_f1))
        chosen_tau = float(thresholds[best_idx])
        strategy = "val_f1_capped_5pct_fpr"
    else:
        k_idx = min(target_k - 1, len(sorted_scores) - 1)
        chosen_tau = float(sorted_scores[k_idx])
        strategy = f"val_top_{target_k}"

    return chosen_tau, {
        "strategy": strategy,
        "val_ap": float(average_precision_score(y_true, scores)) if y_true.sum() > 0 else 0.0,
    }


def precision_at_k(y_true: np.ndarray, anomaly_scores: np.ndarray, k: int) -> float:
    n = min(k, len(y_true))
    if n <= 0:
        return 0.0
    top_idx = np.argpartition(anomaly_scores, -n)[-n:]
    return float(np.mean(y_true[top_idx]))


def evaluate_predictions(
    y_true: np.ndarray,
    anomaly_scores: np.ndarray,
    threshold: float,
    meta_df: pd.DataFrame | None = None,
    inference_p50_ms: float = 0.0,
    inference_p95_ms: float = 0.0,
) -> dict[str, Any]:
    """Compute complete imbalance-aware evaluation payload."""
    y = np.asarray(y_true, dtype=int)
    scores = np.asarray(anomaly_scores, dtype=np.float64)
    y_pred = (scores >= threshold).astype(int)

    tn, fp, fn, tp = confusion_matrix(y, y_pred, labels=[0, 1]).ravel()
    prec = float(precision_score(y, y_pred, zero_division=0))
    rec = float(recall_score(y, y_pred, zero_division=0))
    f1 = float(f1_score(y, y_pred, zero_division=0))
    ap = float(average_precision_score(y, scores)) if y.sum() > 0 else 0.0
    fpr = float(fp / max(fp + tn, 1))
    roc_auc = float(roc_auc_score(y, scores)) if 0 < y.sum() < len(y) else None

    p_at_k = {
        str(k): round(precision_at_k(y, scores, k), 5)
        for k in (50, 100, 500, 1000)
        if k <= len(y)
    }

    # Downsample PR curve to <= 160 points for compact PostgreSQL JSONB storage
    pr_p, pr_r, _ = precision_recall_curve(y, scores)
    if len(pr_p) > 160:
        idx = np.linspace(0, len(pr_p) - 1, 160, dtype=int)
        pr_p_ds = pr_p[idx]
        pr_r_ds = pr_r[idx]
    else:
        pr_p_ds = pr_p
        pr_r_ds = pr_r

    fp_slices: dict[str, Any] = {}
    if meta_df is not None and len(meta_df) == len(y):
        neg_mask = y == 0
        fp_mask = neg_mask & (y_pred == 1)
        if "payment_format" in meta_df.columns:
            fmt_stats = {}
            for fmt, grp_idx in meta_df.groupby("payment_format", observed=True).groups.items():
                pos_arr = np.asarray(list(grp_idx), dtype=int)
                neg_cnt = int(neg_mask[pos_arr].sum())
                fp_cnt = int(fp_mask[pos_arr].sum())
                fmt_stats[str(fmt)] = {
                    "neg_total": neg_cnt,
                    "fp_count": fp_cnt,
                    "fpr": round(fp_cnt / max(neg_cnt, 1), 6),
                }
            fp_slices["by_payment_format"] = fmt_stats
        if "payment_currency" in meta_df.columns:
            curr_stats = {}
            for cur, grp_idx in meta_df.groupby("payment_currency", observed=True).groups.items():
                pos_arr = np.asarray(list(grp_idx), dtype=int)
                neg_cnt = int(neg_mask[pos_arr].sum())
                fp_cnt = int(fp_mask[pos_arr].sum())
                if fp_cnt > 0:
                    curr_stats[str(cur)] = {
                        "neg_total": neg_cnt,
                        "fp_count": fp_cnt,
                        "fpr": round(fp_cnt / max(neg_cnt, 1), 6),
                    }
            fp_slices["by_currency_nonzero_fp"] = curr_stats

    return {
        "precision_score": round(prec, 5),
        "recall_score": round(rec, 5),
        "f1_score": round(f1, 5),
        "average_precision": round(ap, 5),
        "fpr": round(fpr, 5),
        "supplementary_roc_auc": round(roc_auc, 5) if roc_auc is not None else None,
        "precision_at_k": p_at_k,
        "confusion_matrix": {
            "tn": int(tn),
            "fp": int(fp),
            "fn": int(fn),
            "tp": int(tp),
            "total": int(len(y)),
            "positive_count": int(y.sum()),
        },
        "pr_curve_points": {
            "precision": [round(float(v), 5) for v in pr_p_ds],
            "recall": [round(float(v), 5) for v in pr_r_ds],
        },
        "fp_slice_analysis": fp_slices,
        "inference_p50_ms": round(inference_p50_ms, 4),
        "inference_p95_ms": round(inference_p95_ms, 4),
    }
