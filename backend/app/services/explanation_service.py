"""Versioned Explainable AI generation, historical graph evidence assembly, and Supabase persistence."""

from __future__ import annotations

from datetime import datetime, timezone
import json
import logging
import time
from typing import Any
from uuid import UUID

import asyncpg

from app.graph.engine import graph_engine
from app.ml.registry import model_registry
from app.ml.schema import get_feature_columns
from app.ml.xai_foundations import (
    DEFAULT_METHODOLOGY,
    EXPLANATION_VERSION,
    KERNEL_SHAP_METHODOLOGY,
    compute_behavioural_explanation,
    compute_local_perturbation_sensitivity,
    compute_single_tx_kernel_shap,
    compute_statistical_deviations,
)
from app.services.replay_service import build_causal_state_until

logger = logging.getLogger(__name__)


def _parse_json_field(val: Any) -> Any:
    if isinstance(val, str):
        try:
            return json.loads(val)
        except Exception:
            return val
    return val


async def get_or_generate_prediction_explanation(
    pool: asyncpg.Pool,
    *,
    transaction_id: UUID,
    requester_id: UUID,
    include_shap: bool = False,
    force_regenerate: bool = False,
    explanation_version: str = EXPLANATION_VERSION,
) -> dict[str, Any]:
    """Retrieve persisted versioned explanation or compute all three XAI layers authentically."""
    methodology = KERNEL_SHAP_METHODOLOGY if include_shap else DEFAULT_METHODOLOGY

    async with pool.acquire() as conn:
        pred_row = await conn.fetchrow(
            """
            SELECT p.id AS prediction_id, p.transaction_id, p.model_id,
                   p.raw_anomaly_score, p.composite_risk_score::float8,
                   p.calibrated_probability::float8, p.is_flagged, p.is_uncertain_boundary,
                   p.inference_latency_ms, p.statistical_deviations, p.perturbation_sensitivity,
                   p.shap_explanation, p.created_at AS prediction_created_at,
                   m.version_tag, e.algorithm, e.feature_tier, e.hyperparameters,
                   t.dataset_id, t.tx_external_id, t.tx_timestamp, t.source_row_index,
                   t.amount_paid::float8, t.payment_currency, t.amount_paid_usd::float8,
                   t.amount_received::float8, t.receiving_currency, t.amount_received_usd::float8,
                   t.payment_format, t.from_bank_code, t.to_bank_code,
                   t.from_account_id, t.to_account_id,
                   fa.canonical_account_id AS canonical_from,
                   ta.canonical_account_id AS canonical_to,
                   fa.account_risk_score::float8 AS from_account_risk_score,
                   ta.account_risk_score::float8 AS to_account_risk_score,
                   al.id AS alert_id, al.status AS alert_status, al.severity AS alert_severity,
                   al.trigger_reason AS alert_trigger_reason
            FROM public.predictions p
            JOIN public.transactions t ON t.id = p.transaction_id
            JOIN public.accounts fa ON fa.id = t.from_account_id
            JOIN public.accounts ta ON ta.id = t.to_account_id
            JOIN public.ml_models m ON m.id = p.model_id
            JOIN public.ml_experiments e ON e.id = m.experiment_id
            JOIN public.datasets d ON d.id = t.dataset_id
            LEFT JOIN public.alerts al ON al.prediction_id = p.id
            WHERE p.transaction_id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            ORDER BY m.is_active DESC, p.created_at DESC
            LIMIT 1
            """,
            transaction_id,
            requester_id,
        )

    if pred_row is None:
        raise LookupError("Prediction explanation target transaction not found or unauthorized.")

    pred_id: UUID = pred_row["prediction_id"]
    model_id: UUID = pred_row["model_id"]
    dataset_id: UUID = pred_row["dataset_id"]

    # Check persistent explanation cache (never recompute unnecessarily unless forced)
    if not force_regenerate:
        async with pool.acquire() as conn:
            cached = await conn.fetchrow(
                """
                SELECT *
                FROM public.prediction_explanations
                WHERE prediction_id = $1
                  AND methodology = $2
                  AND explanation_version = $3
                  AND status = 'completed'
                LIMIT 1
                """,
                pred_id,
                methodology,
                explanation_version,
            )
            if cached is None and not include_shap:
                # Also reuse KernelSHAP version if it was already generated for this prediction!
                cached = await conn.fetchrow(
                    """
                    SELECT *
                    FROM public.prediction_explanations
                    WHERE prediction_id = $1 AND status = 'completed'
                    ORDER BY created_at DESC
                    LIMIT 1
                    """,
                    pred_id,
                )
        if cached is not None:
            return _format_persisted_explanation(pred_row, cached, cached_hit=True)

    # Compute genuine explanation using the ORIGINAL persisted model artifact (never newer replacement!)
    t0 = time.perf_counter()
    bundle = await model_registry.load_model_by_id(pool, model_id=model_id)
    if bundle is None:
        raise RuntimeError(f"Persisted model artifact for model_id={model_id} could not be loaded.")

    ts_dt: datetime = pred_row["tx_timestamp"]
    row_idx = int(pred_row["source_row_index"])

    causal_state = await build_causal_state_until(
        pool, dataset_id, row_idx, bundle, max_warmup_rows=5000
    )
    f_row = causal_state.extract_and_update(
        ts_sec=int(ts_dt.timestamp()),
        hour=ts_dt.hour,
        dow=ts_dt.weekday(),
        canonical_from=pred_row["canonical_from"],
        canonical_to=pred_row["canonical_to"],
        from_bank=pred_row["from_bank_code"],
        to_bank=pred_row["to_bank_code"],
        amount_paid=float(pred_row["amount_paid"]),
        payment_currency=pred_row["payment_currency"],
        amount_received=float(pred_row["amount_received"]),
        receiving_currency=pred_row["receiving_currency"],
        payment_format=pred_row["payment_format"],
    )

    num_cols, cat_cols = get_feature_columns(bundle.feature_tier)

    # Layer 1: Statistical Deviations
    stat_ev = compute_statistical_deviations(
        feature_row=f_row,
        reference_stats=bundle.reference_stats,
        numeric_cols=num_cols,
        top_k=10,
    )

    # Layer 2A: Local Perturbation + Grouped Domain Sensitivity
    sens_ev = compute_local_perturbation_sensitivity(
        preprocessor=bundle.preprocessor,
        estimator=bundle.estimator,
        feature_row=f_row,
        reference_stats=bundle.reference_stats,
        numeric_cols=num_cols,
        categorical_cols=cat_cols,
        baseline_anomaly_score=float(pred_row["raw_anomaly_score"]),
        top_k=8,
    )

    # Deterministic Behavioural Findings
    behav_ev = compute_behavioural_explanation(f_row)

    # Layer 2B: Conditional KernelSHAP if requested
    shap_ev: dict[str, Any] | None = _parse_json_field(pred_row["shap_explanation"])
    if include_shap and not (isinstance(shap_ev, dict) and shap_ev.get("available")):
        shap_ev = compute_single_tx_kernel_shap(
            preprocessor=bundle.preprocessor,
            estimator=bundle.estimator,
            feature_row=f_row,
            reference_stats=bundle.reference_stats,
            numeric_cols=num_cols,
            categorical_cols=cat_cols,
            nsamples=80,
        )

    # Layer 3: Strict Historical Causal Graph Evidence (<= original tx_timestamp only)
    graph_ev = await build_historical_graph_evidence(
        pool=pool,
        dataset_id=dataset_id,
        from_account_id=pred_row["from_account_id"],
        to_account_id=pred_row["to_account_id"],
        canonical_from=pred_row["canonical_from"],
        canonical_to=pred_row["canonical_to"],
        cutoff_ts=ts_dt,
        model_version=str(pred_row["version_tag"]),
    )

    # Immutable Prediction Snapshot & Interpretation Metadata
    hyperparams = _parse_json_field(pred_row["hyperparameters"]) or {}
    score_cfg = bundle.score_config
    pred_snapshot = {
        "prediction_id": str(pred_id),
        "transaction_id": str(transaction_id),
        "tx_external_id": pred_row["tx_external_id"],
        "tx_timestamp": ts_dt.isoformat(),
        "amount_paid": float(pred_row["amount_paid"]),
        "payment_currency": pred_row["payment_currency"],
        "amount_paid_usd": float(pred_row["amount_paid_usd"]),
        "payment_format": pred_row["payment_format"],
        "canonical_from": pred_row["canonical_from"],
        "canonical_to": pred_row["canonical_to"],
        "dataset_id": str(dataset_id),
        "model_id": str(model_id),
        "model_version": pred_row["version_tag"],
        "algorithm": pred_row["algorithm"],
        "feature_tier": pred_row["feature_tier"],
        "hyperparameters": hyperparams,
        "raw_anomaly_score": float(pred_row["raw_anomaly_score"]),
        "composite_risk_score": float(pred_row["composite_risk_score"]),
        "calibrated_probability": None,
        "applied_threshold_anomaly": round(float(score_cfg.threshold_anomaly), 6),
        "val_p50_anomaly": round(float(score_cfg.val_p50_anomaly), 6),
        "val_p99_anomaly": round(float(score_cfg.val_p99_anomaly), 6),
        "is_flagged": bool(pred_row["is_flagged"]),
        "is_uncertain_boundary": bool(pred_row["is_uncertain_boundary"]),
        "prediction_timestamp": pred_row["prediction_created_at"].isoformat(),
        "alert_id": str(pred_row["alert_id"]) if pred_row["alert_id"] else None,
        "alert_status": pred_row["alert_status"],
        "alert_severity": pred_row["alert_severity"],
    }

    limitations: list[str] = [
        "Normalized risk score (0–100) reflects empirical validation percentile abnormality relative to learned normal behaviour, NOT a calibrated probability of fraud.",
        "One-Class SVM RBF decision boundary is non-linear; local feature sensitivities are directional deltas around this point rather than causal or additive attributions.",
        "Dataset reflects synthetic AML transfer patterns without authentication, IP, or device telemetry; behavioural alerts cannot independently establish account takeover.",
        "Supporting graph connections represent structural flow history up to the transaction timestamp, not definitive proof of coordinated misconduct.",
    ]
    if stat_ev.get("cold_start_account"):
        limitations.append("Sender was observed with zero prior transactions (cold-start baseline priors applied).")
    if bool(pred_row["is_uncertain_boundary"]):
        limitations.append("Boundary prediction falls close to the validation anomaly threshold; human verification is strongly advised.")

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    async with pool.acquire() as conn:
        async with conn.transaction():
            saved = await conn.fetchrow(
                """
                INSERT INTO public.prediction_explanations (
                  prediction_id, transaction_id, model_id, dataset_id, requested_by,
                  explanation_version, methodology, status,
                  prediction_snapshot, statistical_evidence, model_sensitivity_evidence,
                  shap_evidence, behavioural_summary, graph_evidence, limitations,
                  historical_reference_ts, computation_runtime_ms
                )
                VALUES (
                  $1, $2, $3, $4, $5,
                  $6, $7, 'completed',
                  $8::jsonb, $9::jsonb, $10::jsonb,
                  $11::jsonb, $12::jsonb, $13::jsonb, $14::jsonb,
                  $15, $16
                )
                ON CONFLICT (prediction_id, methodology, explanation_version)
                DO UPDATE SET
                  prediction_snapshot = EXCLUDED.prediction_snapshot,
                  statistical_evidence = EXCLUDED.statistical_evidence,
                  model_sensitivity_evidence = EXCLUDED.model_sensitivity_evidence,
                  shap_evidence = COALESCE(EXCLUDED.shap_evidence, public.prediction_explanations.shap_evidence),
                  behavioural_summary = EXCLUDED.behavioural_summary,
                  graph_evidence = EXCLUDED.graph_evidence,
                  limitations = EXCLUDED.limitations,
                  computation_runtime_ms = EXCLUDED.computation_runtime_ms,
                  status = 'completed'
                RETURNING *
                """,
                pred_id,
                transaction_id,
                model_id,
                dataset_id,
                requester_id,
                explanation_version,
                methodology,
                json.dumps(pred_snapshot, default=str),
                json.dumps(stat_ev, default=str),
                json.dumps(sens_ev, default=str),
                json.dumps(shap_ev, default=str) if shap_ev is not None else None,
                json.dumps(behav_ev, default=str),
                json.dumps(graph_ev, default=str),
                json.dumps(limitations, default=str),
                ts_dt,
                elapsed_ms,
            )
            # Keep backward-compatible prediction columns synced as well
            await conn.execute(
                """
                UPDATE public.predictions
                SET statistical_deviations = $2::jsonb,
                    perturbation_sensitivity = $3::jsonb,
                    shap_explanation = COALESCE($4::jsonb, shap_explanation)
                WHERE id = $1
                """,
                pred_id,
                json.dumps(stat_ev),
                json.dumps(sens_ev),
                json.dumps(shap_ev) if shap_ev is not None else None,
            )

    return _format_persisted_explanation(pred_row, saved, cached_hit=False)


async def build_historical_graph_evidence(
    *,
    pool: asyncpg.Pool,
    dataset_id: UUID,
    from_account_id: UUID,
    to_account_id: UUID,
    canonical_from: str,
    canonical_to: str,
    cutoff_ts: datetime,
    model_version: str,
) -> dict[str, Any]:
    """Assemble strict causal NetworkX graph context up to cutoff_ts."""
    cache = await graph_engine.get_or_build(dataset_id)
    dto = graph_engine.query_subgraph(
        cache,
        seed_account_id=canonical_from,
        hops=1,
        max_nodes=45,
        max_edges=120,
        end_ts=cutoff_ts.isoformat(),
    )

    from_meta = cache.node_meta.get(canonical_from, {})
    to_meta = cache.node_meta.get(canonical_to, {})

    async with pool.acquire() as conn:
        related_flagged = await conn.fetch(
            """
            SELECT t.id, t.tx_timestamp, t.amount_paid_usd::float8, t.payment_format,
                   fa.canonical_account_id AS from_account, ta.canonical_account_id AS to_account,
                   p.composite_risk_score::float8, p.is_flagged
            FROM public.transactions t
            JOIN public.accounts fa ON fa.id = t.from_account_id
            JOIN public.accounts ta ON ta.id = t.to_account_id
            LEFT JOIN public.predictions p ON p.transaction_id = t.id
            WHERE t.dataset_id = $1
              AND t.tx_timestamp <= $2
              AND (t.from_account_id IN ($3, $4) OR t.to_account_id IN ($3, $4))
              AND COALESCE(p.is_flagged, false) = true
            ORDER BY t.tx_timestamp DESC
            LIMIT 8
            """,
            dataset_id,
            cutoff_ts,
            from_account_id,
            to_account_id,
        )

    return {
        "graph_scope": f"1-hop causal neighborhood around {canonical_from} & {canonical_to}",
        "historical_snapshot_timestamp": cutoff_ts.isoformat(),
        "model_version": model_version,
        "truncated": bool(dto["meta"].get("truncated_by_budget", False)),
        "visible_nodes": len(dto["nodes"]),
        "visible_edges": len(dto["edges"]),
        "sender_summary": {
            "account_key": canonical_from,
            "db_id": str(from_account_id),
            "risk_score": from_meta.get("risk_score", 0.0),
            "pagerank_score": from_meta.get("pagerank_score", 0.0),
            "community_id": cache.communities.get(canonical_from),
            "in_degree_window": int(cache.multi_graph.in_degree(canonical_from)) if canonical_from in cache.multi_graph else 0,
            "out_degree_window": int(cache.multi_graph.out_degree(canonical_from)) if canonical_from in cache.multi_graph else 0,
        },
        "receiver_summary": {
            "account_key": canonical_to,
            "db_id": str(to_account_id),
            "risk_score": to_meta.get("risk_score", 0.0),
            "pagerank_score": to_meta.get("pagerank_score", 0.0),
            "community_id": cache.communities.get(canonical_to),
            "in_degree_window": int(cache.multi_graph.in_degree(canonical_to)) if canonical_to in cache.multi_graph else 0,
            "out_degree_window": int(cache.multi_graph.out_degree(canonical_to)) if canonical_to in cache.multi_graph else 0,
        },
        "connected_accounts_sample": dto["nodes"][:12],
        "connected_edges_sample": dto["edges"][:15],
        "associated_flagged_transactions": [
            {
                **dict(r),
                "id": str(r["id"]),
                "tx_timestamp": r["tx_timestamp"].isoformat() if hasattr(r["tx_timestamp"], "isoformat") else str(r["tx_timestamp"]),
            }
            for r in related_flagged
        ],
        "limitations": (
            "Graph relationships summarize structural transfers observed up to the transaction timestamp within the operational slice; "
            "connectivity to an anomalous edge does not constitute proof of guilt."
        ),
    }


def _format_persisted_explanation(pred_row: Any, expl_row: Any, *, cached_hit: bool) -> dict[str, Any]:
    stat_ev = _parse_json_field(expl_row["statistical_evidence"])
    sens_ev = _parse_json_field(expl_row["model_sensitivity_evidence"])
    shap_ev = _parse_json_field(expl_row["shap_evidence"])
    return {
        "explanation_id": str(expl_row["id"]),
        "prediction_id": str(expl_row["prediction_id"]),
        "transaction_id": str(expl_row["transaction_id"]),
        "model_id": str(expl_row["model_id"]),
        "dataset_id": str(expl_row["dataset_id"]),
        "explanation_version": expl_row["explanation_version"],
        "methodology": expl_row["methodology"],
        "status": expl_row["status"],
        "cached": cached_hit,
        "historical_reference_ts": expl_row["historical_reference_ts"].isoformat() if expl_row["historical_reference_ts"] else None,
        "computation_runtime_ms": float(expl_row["computation_runtime_ms"]),
        "created_at": expl_row["created_at"].isoformat(),
        "prediction_snapshot": _parse_json_field(expl_row["prediction_snapshot"]),
        "statistical_evidence": stat_ev,
        "model_sensitivity_evidence": sens_ev,
        "shap_evidence": shap_ev,
        # Backward-compatible aliases for Phase 5-7 callers/tests
        "statistical_deviations": stat_ev,
        "perturbation_sensitivity": sens_ev,
        "shap_explanation": shap_ev,
        "behavioural_summary": _parse_json_field(expl_row["behavioural_summary"]),
        "graph_evidence": _parse_json_field(expl_row["graph_evidence"]),
        "limitations": _parse_json_field(expl_row["limitations"]) or [],
    }
