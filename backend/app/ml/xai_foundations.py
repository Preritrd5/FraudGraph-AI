"""Explainable AI engine: statistical feature deviations, OCSVM sensitivity, deterministic behavioural findings, and conditional KernelSHAP."""

from __future__ import annotations

import logging
import time
from typing import Any

import numpy as np
import pandas as pd

from app.ml.scorer import decision_to_anomaly_score

logger = logging.getLogger(__name__)

EXPLANATION_VERSION = "xai-v2"
DEFAULT_METHODOLOGY = "ocsvm_stat_sensitivity_graph_v2"
KERNEL_SHAP_METHODOLOGY = "ocsvm_stat_sensitivity_shap_graph_v2"

FEATURE_META: dict[str, tuple[str, str]] = {
    "log_amount_paid_usd": ("log1p(USD)", "Tier 1 Transaction"),
    "log_amount_recv_usd": ("log1p(USD)", "Tier 1 Transaction"),
    "fx_conversion_gap_ratio": ("USD ratio delta", "Tier 1 Transaction"),
    "is_self_loop": ("binary (0/1)", "Tier 1 Transaction"),
    "is_cross_bank": ("binary (0/1)", "Tier 1 Transaction"),
    "is_cross_currency": ("binary (0/1)", "Tier 1 Transaction"),
    "hour_sin": ("cyclical [-1,1]", "Tier 1 Transaction"),
    "hour_cos": ("cyclical [-1,1]", "Tier 1 Transaction"),
    "dow_sin": ("cyclical [-1,1]", "Tier 1 Transaction"),
    "dow_cos": ("cyclical [-1,1]", "Tier 1 Transaction"),
    "sender_is_cold_start": ("binary (0/1)", "Tier 2 Behavioural"),
    "sender_tx_count_1h": ("tx count (1h)", "Tier 2 Behavioural"),
    "sender_tx_count_24h": ("tx count (24h)", "Tier 2 Behavioural"),
    "sender_tx_count_7d": ("tx count (7d)", "Tier 2 Behavioural"),
    "sender_amt_sum_24h_log": ("log1p(USD 24h)", "Tier 2 Behavioural"),
    "sender_amt_mean_hist_log": ("log1p(USD hist)", "Tier 2 Behavioural"),
    "sender_amt_zscore_hist": ("std devs", "Tier 2 Behavioural"),
    "sender_amt_ratio_to_hist_log": ("log1p(ratio)", "Tier 2 Behavioural"),
    "sender_secs_since_last_tx_log": ("log1p(sec)", "Tier 2 Behavioural"),
    "receiver_tx_count_24h": ("tx count (24h)", "Tier 2 Behavioural"),
    "sender_unique_receivers_7d": ("unique accts (7d)", "Tier 2 Behavioural"),
    "is_new_counterparty": ("binary (0/1)", "Tier 2 Behavioural"),
    "sender_format_novelty": ("binary (0/1)", "Tier 2 Behavioural"),
    "sender_currency_novelty": ("binary (0/1)", "Tier 2 Behavioural"),
    "sender_hist_out_degree": ("unique out-edges", "Tier 3 Graph"),
    "sender_hist_in_degree": ("unique in-edges", "Tier 3 Graph"),
    "receiver_hist_in_degree": ("unique in-edges", "Tier 3 Graph"),
    "receiver_hist_out_degree": ("unique out-edges", "Tier 3 Graph"),
    "sender_net_flow_imbalance": ("ratio [-1,1]", "Tier 3 Graph"),
    "pair_reciprocity_flag": ("binary (0/1)", "Tier 3 Graph"),
    "shared_1hop_counterparties": ("shared accts", "Tier 3 Graph"),
    "sender_ego_density_approx": ("density [0,1]", "Tier 3 Graph"),
    "sender_pagerank_snapshot": ("PageRank", "Tier 3 Graph"),
    "receiver_pagerank_snapshot": ("PageRank", "Tier 3 Graph"),
    "same_community_snapshot": ("binary (0/1)", "Tier 3 Graph"),
}

DOMAIN_GROUPS: list[tuple[str, list[str]]] = [
    ("velocity_burst_group", ["sender_tx_count_1h", "sender_tx_count_24h", "sender_tx_count_7d", "sender_amt_sum_24h_log"]),
    ("amount_scale_group", ["log_amount_paid_usd", "log_amount_recv_usd", "sender_amt_ratio_to_hist_log"]),
    ("sender_degree_group", ["sender_hist_out_degree", "sender_hist_in_degree", "sender_ego_density_approx"]),
    ("receiver_degree_group", ["receiver_hist_in_degree", "receiver_hist_out_degree", "receiver_pagerank_snapshot"]),
]


def build_reference_statistics(
    train_normal_df: pd.DataFrame,
    numeric_cols: list[str],
    categorical_cols: list[str],
) -> dict[str, Any]:
    """Compute Train-only normal baseline distributions for statistical deviation explainability."""
    num_stats: dict[str, dict[str, float]] = {}
    sample_n = int(len(train_normal_df))
    for col in numeric_cols:
        vals = train_normal_df[col].to_numpy(dtype=np.float64)
        vals = vals[np.isfinite(vals)]
        if len(vals) == 0:
            num_stats[col] = {
                "mean": 0.0,
                "std": 1.0,
                "p25": 0.0,
                "p50": 0.0,
                "p75": 0.0,
                "p95": 0.0,
                "iqr": 0.0,
                "n": 0,
            }
            continue
        mean_v = float(np.mean(vals))
        std_v = float(np.std(vals))
        p25 = float(np.percentile(vals, 25))
        p50 = float(np.percentile(vals, 50))
        p75 = float(np.percentile(vals, 75))
        p95 = float(np.percentile(vals, 95))
        num_stats[col] = {
            "mean": round(mean_v, 6),
            "std": round(max(std_v, 1e-4), 6),
            "raw_std": round(std_v, 6),
            "p25": round(p25, 6),
            "p50": round(p50, 6),
            "p75": round(p75, 6),
            "p95": round(p95, 6),
            "iqr": round(max(p75 - p25, 0.0), 6),
            "n": int(len(vals)),
        }

    cat_stats: dict[str, dict[str, float]] = {}
    for col in categorical_cols:
        vc = train_normal_df[col].astype(str).value_counts(normalize=True)
        cat_stats[col] = {str(k): round(float(v), 5) for k, v in vc.items()}

    return {
        "numeric": num_stats,
        "categorical": cat_stats,
        "reference_sample_size": sample_n,
        "reference_window": "Train Normal Baseline (<= 2022-09-06T13:36:00Z)",
    }


def compute_statistical_deviations(
    feature_row: dict[str, Any],
    reference_stats: dict[str, Any],
    numeric_cols: list[str],
    top_k: int = 10,
) -> dict[str, Any]:
    """Compute statistical z-score & percentile comparisons against Train normal reference."""
    num_ref = reference_stats.get("numeric", {})
    ref_n = int(reference_stats.get("reference_sample_size") or 25_000)
    ref_window = str(reference_stats.get("reference_window") or "Train Normal Baseline")
    is_cold_start = float(feature_row.get("sender_is_cold_start", 0.0)) >= 0.5

    factors: list[dict[str, Any]] = []
    for col in numeric_cols:
        raw_val = feature_row.get(col)
        missing_flag = raw_val is None or (isinstance(raw_val, float) and not np.isfinite(raw_val))
        val = 0.0 if missing_flag else float(raw_val)

        ref = num_ref.get(col, {"mean": 0.0, "std": 1.0, "p50": 0.0, "p95": 0.0})
        raw_std = float(ref.get("raw_std", ref.get("std", 1.0)))
        std_safe = max(float(ref.get("std", 1.0)), 1e-4)
        mean_v = float(ref.get("mean", 0.0))
        p50_v = float(ref.get("p50", mean_v))
        p95_v = float(ref.get("p95", mean_v))
        iqr_v = float(ref.get("iqr", 0.0))

        unit, group_label = FEATURE_META.get(col, ("unitless", "Model Feature"))
        if missing_flag:
            avail_status = "missing_imputed"
            z = 0.0
        elif raw_std < 1e-9:
            avail_status = "zero_variance_reference"
            z = 0.0
        elif is_cold_start and col.startswith("sender_amt_") or (is_cold_start and col == "sender_secs_since_last_tx_log"):
            avail_status = "cold_start_prior_fallback"
            z = (val - mean_v) / std_safe
        else:
            avail_status = "available"
            z = (val - mean_v) / std_safe

        iqr_scale = iqr_v / 1.349 if iqr_v > 1e-6 else std_safe
        robust_z = (val - p50_v) / max(iqr_scale, 1e-4) if avail_status in ("available", "cold_start_prior_fallback") else 0.0

        factors.append(
            {
                "feature": col,
                "group": group_label,
                "unit": unit,
                "observed": round(val, 4),
                "normal_mean": round(mean_v, 4),
                "normal_median": round(p50_v, 4),
                "normal_p95": round(p95_v, 4),
                "iqr": round(iqr_v, 4),
                "z_score": round(float(z), 3),
                "robust_z": round(float(robust_z), 3),
                "abs_z": round(abs(float(z)), 3),
                "direction": "above_normal" if z >= 0 else "below_normal",
                "reference_window": ref_window,
                "reference_sample_size": int(ref.get("n") or ref_n),
                "data_availability": avail_status,
            }
        )

    factors.sort(key=lambda d: d["abs_z"], reverse=True)
    caveats: list[str] = []
    if is_cold_start:
        caveats.append(
            "Sender had no strictly prior transaction history at prediction timestamp (cold-start fallback applied to baseline amounts and inter-arrival windows)."
        )
    if float(feature_row.get("is_cross_currency", 0.0)) >= 0.5:
        caveats.append(
            "Cross-currency transaction converted via dataset-derived FX reference ratios; log1p(USD) compares purchasing-scale equivalence, not external market spot feeds."
        )

    return {
        "method": "statistical_z_score",
        "reference_window": ref_window,
        "reference_sample_size": ref_n,
        "cold_start_account": is_cold_start,
        "disclaimer": (
            "Statistical deviation measures distance from the Train normal reference distribution. "
            "Large z-scores indicate distributional rarity, NOT causal model importance or fraud proof."
        ),
        "caveats": caveats,
        "top_deviations": factors[:top_k],
    }


def compute_local_perturbation_sensitivity(
    *,
    preprocessor: Any,
    estimator: Any,
    feature_row: dict[str, Any],
    reference_stats: dict[str, Any],
    numeric_cols: list[str],
    categorical_cols: list[str],
    baseline_anomaly_score: float,
    top_k: int = 8,
) -> dict[str, Any]:
    """Measure genuine One-Class SVM local score sensitivity using single + domain-grouped references."""
    t0 = time.perf_counter()
    num_ref = reference_stats.get("numeric", {})
    cat_ref = reference_stats.get("categorical", {})
    all_cols = numeric_cols + categorical_cols

    perturbed_rows: list[dict[str, Any]] = []
    perturbed_meta: list[tuple[str, str, Any, Any]] = []  # (name, kind, orig_val, ref_val)

    for col in numeric_cols:
        clone = {c: feature_row.get(c, 0.0) for c in all_cols}
        med_val = float(num_ref.get(col, {}).get("p50", 0.0))
        if col in ("is_self_loop", "is_cross_bank", "is_cross_currency", "sender_is_cold_start", "is_new_counterparty", "sender_format_novelty", "sender_currency_novelty", "pair_reciprocity_flag", "same_community_snapshot"):
            med_val = round(med_val)
        orig_val = clone[col]
        clone[col] = med_val
        perturbed_rows.append(clone)
        perturbed_meta.append((col, "single_numeric", orig_val, med_val))

    for col in categorical_cols:
        dist = cat_ref.get(col, {})
        if not dist:
            continue
        mode_val = max(dist.items(), key=lambda kv: kv[1])[0]
        orig_val = str(feature_row.get(col, mode_val))
        clone = {c: feature_row.get(c, 0.0) for c in all_cols}
        clone[col] = mode_val
        perturbed_rows.append(clone)
        perturbed_meta.append((col, "categorical_mode", orig_val, mode_val))

    for grp_name, grp_cols in DOMAIN_GROUPS:
        valid_cols = [c for c in grp_cols if c in numeric_cols]
        if len(valid_cols) < 2:
            continue
        clone = {c: feature_row.get(c, 0.0) for c in all_cols}
        for c in valid_cols:
            clone[c] = float(num_ref.get(c, {}).get("p50", 0.0))
        perturbed_rows.append(clone)
        perturbed_meta.append((grp_name, "grouped_conditional", "observed_group", "train_median_group"))

    if not perturbed_rows:
        return {"method": "local_median_perturbation", "top_contributions": [], "grouped_sensitivities": []}

    df_pert = pd.DataFrame(perturbed_rows, columns=all_cols)
    X_pert = preprocessor.transform(df_pert)
    pert_scores = decision_to_anomaly_score(estimator.decision_function(X_pert))
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    single_contribs: list[dict[str, Any]] = []
    grouped_contribs: list[dict[str, Any]] = []
    for (name, kind, orig_val, ref_val), p_score in zip(perturbed_meta, pert_scores):
        delta = float(baseline_anomaly_score - p_score)
        item = {
            "feature": name,
            "perturbation_kind": kind,
            "observed_value": orig_val if isinstance(orig_val, str) else round(float(orig_val), 4),
            "reference_value": ref_val if isinstance(ref_val, str) else round(float(ref_val), 4),
            "unit": FEATURE_META.get(name, ("categorical" if kind == "categorical_mode" else "grouped", ""))[0],
            "anomaly_delta_vs_median": round(delta, 5),
            "abs_delta": round(abs(delta), 5),
            "effect": "increases_anomaly" if delta > 0 else ("reduces_anomaly" if delta < 0 else "neutral"),
        }
        if kind == "grouped_conditional":
            grouped_contribs.append(item)
        else:
            single_contribs.append(item)

    single_contribs.sort(key=lambda d: d["abs_delta"], reverse=True)
    grouped_contribs.sort(key=lambda d: d["abs_delta"], reverse=True)
    return {
        "method": "local_median_perturbation",
        "computation_ms": elapsed_ms,
        "baseline_anomaly_score": round(float(baseline_anomaly_score), 6),
        "disclaimer": (
            "Genuine One-Class SVM output change measured by holding all other attributes fixed and resetting "
            "the target feature (or coherent domain group) to its Train normal median/mode. "
            "Non-additive due to the RBF kernel; values are signed decision-score deltas, not exact Shapley shares."
        ),
        "top_contributions": single_contribs[:top_k],
        "grouped_sensitivities": grouped_contribs,
    }


def compute_behavioural_explanation(feature_row: dict[str, Any]) -> dict[str, Any]:
    """Deterministic, feature-traceable behavioural anomaly findings without invented attributes."""
    findings: list[dict[str, Any]] = []
    is_cold = float(feature_row.get("sender_is_cold_start", 0.0)) >= 0.5

    findings.append(
        {
            "category": "account_history_coverage",
            "title": "Cold-Start Account Profile" if is_cold else "Established Account History",
            "evidence": (
                "No prior historical transactions existed for the sender before this event timestamp."
                if is_cold
                else f"Sender historical prior baseline active (7d outbound tx: {int(feature_row.get('sender_tx_count_7d', 0))}, mean log USD: {float(feature_row.get('sender_amt_mean_hist_log', 0.0)):.2f})."
            ),
            "supporting_features": {"sender_is_cold_start": float(feature_row.get("sender_is_cold_start", 0.0))},
        }
    )

    tx1h = int(round(float(feature_row.get("sender_tx_count_1h", 0.0))))
    tx24h = int(round(float(feature_row.get("sender_tx_count_24h", 0.0))))
    uniq7d = int(round(float(feature_row.get("sender_unique_receivers_7d", 0.0))))
    if tx1h > 0 or tx24h > 0:
        findings.append(
            {
                "category": "velocity_and_fanout",
                "title": "Short-Window Outbound Activity",
                "evidence": f"Prior to this transfer: {tx1h} tx in 1h, {tx24h} tx in 24h, across {uniq7d} unique counterparties over 7 days.",
                "supporting_features": {
                    "sender_tx_count_1h": tx1h,
                    "sender_tx_count_24h": tx24h,
                    "sender_unique_receivers_7d": uniq7d,
                },
            }
        )

    amt_z = float(feature_row.get("sender_amt_zscore_hist", 0.0))
    if abs(amt_z) >= 1.5 and not is_cold:
        findings.append(
            {
                "category": "amount_deviation",
                "title": "Transaction Amount Deviation vs Sender History",
                "evidence": f"Transaction USD amount differs by z = {amt_z:+.2f} standard deviations relative to sender's own prior history.",
                "supporting_features": {
                    "sender_amt_zscore_hist": round(amt_z, 3),
                    "log_amount_paid_usd": round(float(feature_row.get("log_amount_paid_usd", 0.0)), 4),
                },
            }
        )

    novelty_flags = []
    if float(feature_row.get("is_new_counterparty", 0.0)) >= 0.5:
        novelty_flags.append("first observed transfer to this counterparty")
    if float(feature_row.get("sender_format_novelty", 0.0)) >= 0.5:
        novelty_flags.append("new payment format vs sender history")
    if float(feature_row.get("sender_currency_novelty", 0.0)) >= 0.5:
        novelty_flags.append("new payment currency vs sender history")
    if novelty_flags:
        findings.append(
            {
                "category": "channel_and_counterparty_novelty",
                "title": "Novel Behavioural Pattern Elements",
                "evidence": "Observed: " + "; ".join(novelty_flags) + ".",
                "supporting_features": {
                    "is_new_counterparty": float(feature_row.get("is_new_counterparty", 0.0)),
                    "sender_format_novelty": float(feature_row.get("sender_format_novelty", 0.0)),
                    "sender_currency_novelty": float(feature_row.get("sender_currency_novelty", 0.0)),
                },
            }
        )

    return {
        "methodology": "deterministic_causal_feature_templates",
        "account_takeover_limitation": (
            "Dataset lacks device, IP, geolocation, or authentication session telemetry; "
            "behavioural velocity/novelty anomalies cannot confirm account takeover without external auth logs."
        ),
        "findings": findings,
    }


def compute_single_tx_kernel_shap(
    *,
    preprocessor: Any,
    estimator: Any,
    feature_row: dict[str, Any],
    reference_stats: dict[str, Any],
    numeric_cols: list[str],
    categorical_cols: list[str],
    nsamples: int = 80,
) -> dict[str, Any]:
    """Compute conditional single-transaction KernelSHAP using deterministic Train reference background."""
    try:
        import shap  # type: ignore
    except Exception as exc:
        return {"available": False, "error": f"SHAP package unavailable: {type(exc).__name__}"}

    all_cols = numeric_cols + categorical_cols
    num_ref = reference_stats.get("numeric", {})
    cat_ref = reference_stats.get("categorical", {})

    # Construct deterministic multi-quantile background strictly from persisted Train normal stats (no test leakage)
    rng = np.random.default_rng(42)
    bg_rows: list[dict[str, Any]] = []
    for i in range(15):
        row_bg: dict[str, Any] = {}
        for col in numeric_cols:
            ref = num_ref.get(col, {"p25": 0.0, "p50": 0.0, "p75": 0.0})
            if i % 3 == 0:
                row_bg[col] = float(ref.get("p50", 0.0))
            elif i % 3 == 1:
                row_bg[col] = float(ref.get("p25", ref.get("p50", 0.0)))
            else:
                row_bg[col] = float(ref.get("p75", ref.get("p50", 0.0)))
        for col in categorical_cols:
            dist = cat_ref.get(col, {})
            if dist:
                keys = list(dist.keys())
                probs = np.array(list(dist.values()), dtype=np.float64)
                probs = probs / np.sum(probs)
                row_bg[col] = str(rng.choice(keys, p=probs))
            else:
                row_bg[col] = str(feature_row.get(col, "OTHER"))
        bg_rows.append(row_bg)

    df_bg = pd.DataFrame(bg_rows, columns=all_cols)
    df_ev = pd.DataFrame([{c: feature_row.get(c, 0.0) for c in all_cols}], columns=all_cols)

    X_bg = preprocessor.transform(df_bg)
    X_ev = preprocessor.transform(df_ev)
    if hasattr(X_bg, "toarray"):
        X_bg = X_bg.toarray()
    if hasattr(X_ev, "toarray"):
        X_ev = X_ev.toarray()

    try:
        feat_names = list(preprocessor.get_feature_names_out())
    except Exception:
        feat_names = [f"f_{i}" for i in range(X_ev.shape[1])]

    def _score_fn(X: np.ndarray) -> np.ndarray:
        return decision_to_anomaly_score(estimator.decision_function(X))

    t0 = time.perf_counter()
    try:
        explainer = shap.KernelExplainer(_score_fn, np.asarray(X_bg, dtype=np.float64))
        vals = explainer.shap_values(np.asarray(X_ev, dtype=np.float64), nsamples=nsamples, silent=True)
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        arr = np.asarray(vals, dtype=np.float64).reshape(-1)
        expected_val = float(np.asarray(explainer.expected_value).reshape(-1)[0])
        pred_val = float(_score_fn(np.asarray(X_ev, dtype=np.float64))[0])

        indexed = [
            {
                "feature": feat_names[i] if i < len(feat_names) else f"f_{i}",
                "shap_value": round(float(arr[i]), 6),
                "abs_shap": round(abs(float(arr[i])), 6),
                "effect": "increases_anomaly" if arr[i] >= 0 else "reduces_anomaly",
            }
            for i in range(len(arr))
        ]
        indexed.sort(key=lambda x: x["abs_shap"], reverse=True)
        return {
            "available": True,
            "method": "KernelExplainer",
            "background_samples": len(bg_rows),
            "background_source": "persisted_train_normal_quantile_synthetic_reference",
            "nsamples": nsamples,
            "latency_ms": elapsed_ms,
            "expected_baseline_score": round(expected_val, 6),
            "predicted_anomaly_score": round(pred_val, 6),
            "top_attributions": indexed[:10],
            "limitations": (
                "KernelSHAP samples transformed features independently, so correlated behavioral and graph "
                "metrics can produce off-manifold synthetic combinations. Compare alongside local sensitivity."
            ),
        }
    except Exception as exc:
        return {"available": False, "error": f"KernelSHAP computation failed: {type(exc).__name__}"}


def benchmark_kernel_shap(
    *,
    estimator: Any,
    X_train_transformed: np.ndarray,
    X_eval_transformed: np.ndarray,
    feature_names: list[str],
    background_size: int = 25,
    eval_samples: int = 10,
) -> dict[str, Any]:
    """Benchmark empirical feasibility & runtime of KernelSHAP on an unsupervised boundary model."""
    try:
        import shap  # type: ignore
    except Exception as exc:
        return {"available": False, "error": f"SHAP import unavailable: {type(exc).__name__}"}

    n_bg = min(background_size, len(X_train_transformed))
    n_ev = min(eval_samples, len(X_eval_transformed))
    if n_bg < 5 or n_ev < 1:
        return {"available": False, "error": "Insufficient samples for SHAP benchmark"}

    rng = np.random.default_rng(42)
    bg_idx = rng.choice(len(X_train_transformed), size=n_bg, replace=False)
    ev_idx = np.arange(n_ev)
    bg_data = X_train_transformed[bg_idx]
    ev_data = X_eval_transformed[ev_idx]

    def _score_fn(X: np.ndarray) -> np.ndarray:
        return decision_to_anomaly_score(estimator.decision_function(X))

    t0 = time.perf_counter()
    try:
        explainer = shap.KernelExplainer(_score_fn, bg_data)
        shap_vals = explainer.shap_values(ev_data, nsamples=100, silent=True)
        elapsed_sec = time.perf_counter() - t0
        arr = np.asarray(shap_vals, dtype=np.float64)
        mean_abs = np.mean(np.abs(arr), axis=0)
        top_idx = np.argsort(mean_abs)[::-1][:8]
        top_global = [
            {
                "feature": feature_names[int(i)] if int(i) < len(feature_names) else f"f_{int(i)}",
                "mean_abs_shap": round(float(mean_abs[int(i)]), 6),
            }
            for i in top_idx
        ]
        per_tx_ms = (elapsed_sec * 1000.0) / n_ev
        return {
            "available": True,
            "method": "KernelExplainer",
            "background_samples": int(n_bg),
            "evaluated_samples": int(n_ev),
            "nsamples_per_eval": 100,
            "total_runtime_sec": round(elapsed_sec, 3),
            "latency_per_tx_ms": round(per_tx_ms, 2),
            "sync_viable_under_100ms": bool(per_tx_ms < 100.0),
            "recommended_execution_mode": "async_on_demand_for_flagged_or_uncertain" if per_tx_ms >= 50.0 else "on_demand",
            "top_global_features": top_global,
        }
    except Exception as exc:
        return {"available": False, "error": f"KernelSHAP execution failed: {type(exc).__name__}"}
