"""Live transaction inference, bounded batch inference, and explainability endpoints."""

import asyncio
from datetime import datetime, timezone
from decimal import Decimal
import json
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
import pandas as pd

from app.db.postgres import db_manager
from app.ml.features import CausalFeatureState
from app.ml.registry import model_registry
from app.ml.schema import get_feature_columns, make_canonical_account, make_tx_external_id
from app.ml.scorer import risk_tier_from_score
from app.schemas.phase5 import BatchInferenceRequest, LiveTransactionInferenceRequest
from app.schemas.phase8 import ExplanationGenerateRequest
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import write_rate_limiter
from app.services.analytics_service import invalidate_analytics_cache, resolve_target_dataset_id
from app.services.explanation_service import get_or_generate_prediction_explanation
from app.services.replay_service import build_causal_state_until, score_and_persist_tx_batch
from app.workers.job_runner import execute_shap_explanation_job

router = APIRouter(tags=["Inference & Explainability"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


@router.post("/inference/transaction", dependencies=[Depends(write_rate_limiter)])
async def score_single_transaction(
    payload: LiveTransactionInferenceRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    bundle = await model_registry.load_model_by_id(pool)
    if bundle is None or bundle.model_id is None:
        raise HTTPException(status_code=503, detail="No verified ML model is currently loaded.")

    target_ds = await resolve_target_dataset_id(pool, payload.dataset_id, user_id=current_user.user_id)
    if payload.dataset_id is not None and target_ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    ts_dt = payload.tx_timestamp or datetime.now(timezone.utc)
    if ts_dt.tzinfo is None:
        ts_dt = ts_dt.replace(tzinfo=timezone.utc)

    c_from = make_canonical_account(payload.from_bank_code, payload.from_account_raw)
    c_to = make_canonical_account(payload.to_bank_code, payload.to_account_raw)

    causal_state = CausalFeatureState(
        fx_table=bundle.fx_table,
        median_hist_usd=bundle.median_hist_usd,
        median_interarrival_secs=bundle.median_interarrival_secs,
    )

    if target_ds is not None:
        async with pool.acquire() as conn:
            hist = await conn.fetch(
                """
                SELECT t.tx_timestamp,
                       fa.canonical_account_id AS canonical_from,
                       ta.canonical_account_id AS canonical_to,
                       t.from_bank_code, t.to_bank_code,
                       t.amount_received::float8, t.receiving_currency,
                       t.amount_paid::float8, t.payment_currency,
                       t.payment_format
                FROM public.transactions t
                JOIN public.accounts fa ON fa.id = t.from_account_id
                JOIN public.accounts ta ON ta.id = t.to_account_id
                WHERE t.dataset_id = $1
                  AND t.tx_timestamp <= $2
                  AND (fa.canonical_account_id IN ($3, $4) OR ta.canonical_account_id IN ($3, $4))
                ORDER BY t.tx_timestamp ASC, t.source_row_index ASC
                LIMIT 250
                """,
                target_ds,
                ts_dt,
                c_from,
                c_to,
            )
        for r in hist:
            rts: datetime = r["tx_timestamp"]
            causal_state.extract_and_update(
                ts_sec=int(rts.timestamp()),
                hour=rts.hour,
                dow=rts.weekday(),
                canonical_from=r["canonical_from"],
                canonical_to=r["canonical_to"],
                from_bank=r["from_bank_code"],
                to_bank=r["to_bank_code"],
                amount_paid=float(r["amount_paid"]),
                payment_currency=r["payment_currency"],
                amount_received=float(r["amount_received"]),
                receiving_currency=r["receiving_currency"],
                payment_format=r["payment_format"],
            )

    feats = causal_state.extract_and_update(
        ts_sec=int(ts_dt.timestamp()),
        hour=ts_dt.hour,
        dow=ts_dt.weekday(),
        canonical_from=c_from,
        canonical_to=c_to,
        from_bank=payload.from_bank_code.strip(),
        to_bank=payload.to_bank_code.strip(),
        amount_paid=payload.amount_paid,
        payment_currency=payload.payment_currency,
        amount_received=payload.amount_received,
        receiving_currency=payload.receiving_currency,
        payment_format=payload.payment_format,
    )

    num_cols, cat_cols = get_feature_columns(bundle.feature_tier)
    ordered_cols = num_cols + cat_cols
    df_one = pd.DataFrame([{c: feats[c] for c in ordered_cols}], columns=ordered_cols)
    scored = model_registry.score_feature_dataframe(bundle, df_one, include_perturbation=True)[0]

    # Optionally persist as a simulated transaction into operational tables
    persisted_tx_id: str | None = None
    if payload.persist_simulated and target_ds is not None:
        async with pool.acquire() as conn:
            async with conn.transaction():
                max_idx = await conn.fetchval(
                    "SELECT COALESCE(MAX(source_row_index), 0) + 1 FROM public.transactions WHERE dataset_id = $1",
                    target_ds,
                )
                from_id = await conn.fetchval(
                    """
                    INSERT INTO public.accounts (dataset_id, canonical_account_id, bank_code, account_raw)
                    VALUES ($1, $2, $3, $4)
                    ON CONFLICT (dataset_id, canonical_account_id) DO UPDATE SET last_tx_at = now()
                    RETURNING id
                    """,
                    target_ds,
                    c_from,
                    payload.from_bank_code.strip(),
                    payload.from_account_raw.strip(),
                )
                to_id = await conn.fetchval(
                    """
                    INSERT INTO public.accounts (dataset_id, canonical_account_id, bank_code, account_raw)
                    VALUES ($1, $2, $3, $4)
                    ON CONFLICT (dataset_id, canonical_account_id) DO UPDATE SET last_tx_at = now()
                    RETURNING id
                    """,
                    target_ds,
                    c_to,
                    payload.to_bank_code.strip(),
                    payload.to_account_raw.strip(),
                )
                ext_id = make_tx_external_id(
                    f"sim_{uuid4().hex[:8]}",
                    int(max_idx),
                    ts_dt.isoformat(),
                    c_from,
                    c_to,
                    payload.amount_paid,
                    payload.payment_currency,
                )
                tx_uuid = await conn.fetchval(
                    """
                    INSERT INTO public.transactions (
                      dataset_id, tx_external_id, source_row_index, tx_timestamp,
                      from_account_id, to_account_id, from_bank_code, to_bank_code,
                      amount_received, receiving_currency, amount_paid, payment_currency,
                      amount_paid_usd, amount_received_usd, payment_format,
                      is_self_loop, is_cross_bank, is_cross_currency, ingestion_source
                    )
                    VALUES (
                      $1, $2, $3, $4, $5, $6, $7, $8,
                      $9, $10, $11, $12, $13, $14, $15,
                      $16, $17, $18, 'simulated'
                    )
                    RETURNING id
                    """,
                    target_ds,
                    ext_id,
                    int(max_idx),
                    ts_dt,
                    from_id,
                    to_id,
                    payload.from_bank_code.strip(),
                    payload.to_bank_code.strip(),
                    Decimal(f"{payload.amount_received:.4f}"),
                    payload.receiving_currency,
                    Decimal(f"{payload.amount_paid:.4f}"),
                    payload.payment_currency,
                    Decimal(f"{max(0.0001, feats['_amount_paid_usd']):.4f}"),
                    Decimal(f"{max(0.0001, feats['_amount_received_usd']):.4f}"),
                    payload.payment_format,
                    c_from == c_to,
                    payload.from_bank_code.strip() != payload.to_bank_code.strip(),
                    payload.payment_currency != payload.receiving_currency,
                )
                persisted_tx_id = str(tx_uuid)
                pred_id = await conn.fetchval(
                    """
                    INSERT INTO public.predictions (
                      transaction_id, model_id, raw_anomaly_score, composite_risk_score,
                      calibrated_probability, is_flagged, is_uncertain_boundary,
                      inference_latency_ms, statistical_deviations, perturbation_sensitivity
                    )
                    VALUES ($1, $2, $3, $4, NULL, $5, $6, $7, $8::jsonb, $9::jsonb)
                    RETURNING id
                    """,
                    tx_uuid,
                    bundle.model_id,
                    float(scored["raw_anomaly_score"]),
                    Decimal(f"{scored['composite_risk_score']:.2f}"),
                    scored["is_flagged"],
                    scored["is_uncertain_boundary"],
                    scored["inference_latency_ms"],
                    json.dumps(scored["statistical_deviations"]),
                    json.dumps(scored["perturbation_sensitivity"]),
                )
                if scored["is_flagged"]:
                    await conn.execute(
                        """
                        INSERT INTO public.alerts (
                          dataset_id, transaction_id, account_id, prediction_id,
                          severity, status, trigger_reason, raw_anomaly_score,
                          composite_risk_score, is_uncertain_boundary
                        )
                        VALUES ($1, $2, $3, $4, $5, 'new', $6, $7, $8, $9)
                        """,
                        target_ds,
                        tx_uuid,
                        from_id,
                        pred_id,
                        risk_tier_from_score(scored["composite_risk_score"]),
                        f"Simulated live inference flagged by {bundle.algorithm} ({bundle.version_tag})",
                        float(scored["raw_anomaly_score"]),
                        Decimal(f"{scored['composite_risk_score']:.2f}"),
                        scored["is_uncertain_boundary"],
                    )

        invalidate_analytics_cache()

    return {
        "model_id": str(bundle.model_id),
        "version_tag": bundle.version_tag,
        "algorithm": bundle.algorithm,
        "feature_tier": bundle.feature_tier,
        "canonical_from": c_from,
        "canonical_to": c_to,
        "persisted_transaction_id": persisted_tx_id,
        "prediction": scored,
    }


@router.post("/inference/batch", dependencies=[Depends(write_rate_limiter)])
async def score_transaction_batch(
    payload: BatchInferenceRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    target_ds = await resolve_target_dataset_id(pool, payload.dataset_id, user_id=current_user.user_id)
    if target_ds is None:
        raise HTTPException(status_code=404, detail="No active dataset found.")

    if payload.model_id is not None:
        async with pool.acquire() as conn:
            allowed_model = await conn.fetchval(
                """
                SELECT m.id
                FROM public.ml_models m
                JOIN public.ml_experiments e ON e.id = m.experiment_id
                JOIN public.datasets d ON d.id = e.dataset_id
                WHERE m.id = $1 AND (d.is_shared = true OR e.created_by = $2)
                """,
                payload.model_id,
                current_user.user_id,
            )
            if allowed_model is None:
                raise HTTPException(status_code=404, detail="Verified ML model not found.")

    bundle = await model_registry.load_model_by_id(pool, model_id=payload.model_id)
    if bundle is None or bundle.model_id is None:
        raise HTTPException(status_code=503, detail="Verified ML model unavailable.")

    async with pool.acquire() as conn:
        tx_rows = await conn.fetch(
            """
            SELECT t.id, t.source_row_index, t.tx_timestamp, t.from_account_id, t.to_account_id,
                   fa.canonical_account_id AS canonical_from,
                   ta.canonical_account_id AS canonical_to,
                   t.from_bank_code, t.to_bank_code,
                   t.amount_received::float8, t.receiving_currency,
                   t.amount_paid::float8, t.payment_currency,
                   t.payment_format
            FROM public.transactions t
            JOIN public.accounts fa ON fa.id = t.from_account_id
            JOIN public.accounts ta ON ta.id = t.to_account_id
            WHERE t.dataset_id = $1 AND t.id = ANY($2::uuid[])
            ORDER BY t.tx_timestamp ASC, t.source_row_index ASC
            """,
            target_ds,
            payload.transaction_ids,
        )
    if not tx_rows:
        return {"processed": 0, "alerts_generated": 0}

    min_row = min(int(r["source_row_index"]) for r in tx_rows)
    causal_state = await build_causal_state_until(pool, target_ds, min_row, bundle)
    processed, alerts_new, _ = await score_and_persist_tx_batch(
        pool, target_ds, bundle, causal_state, [dict(r) for r in tx_rows]
    )
    return {
        "model_id": str(bundle.model_id),
        "version_tag": bundle.version_tag,
        "processed": processed,
        "alerts_generated": alerts_new,
    }


@router.get("/predictions/{transaction_id}/explain")
async def explain_transaction_prediction(
    transaction_id: UUID,
    include_shap: bool = Query(default=False),
    force_regenerate: bool = Query(default=False),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Return cached or freshly computed 3-layer explanation (Statistical, OCSVM Sensitivity / optional SHAP, Graph)."""
    pool = _require_pool()
    try:
        return await get_or_generate_prediction_explanation(
            pool,
            transaction_id=transaction_id,
            requester_id=current_user.user_id,
            include_shap=include_shap,
            force_regenerate=force_regenerate,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/predictions/{transaction_id}/explain", dependencies=[Depends(write_rate_limiter)])
async def generate_transaction_explanation(
    transaction_id: UUID,
    payload: ExplanationGenerateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Trigger synchronous explanation or asynchronous KernelSHAP background job."""
    pool = _require_pool()
    if payload.async_job:
        async with pool.acquire() as conn:
            tx_ds = await conn.fetchval(
                """
                SELECT t.dataset_id
                FROM public.transactions t
                JOIN public.datasets d ON d.id = t.dataset_id
                WHERE t.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
                """,
                transaction_id,
                current_user.user_id,
            )
            if tx_ds is None:
                raise HTTPException(status_code=404, detail="Transaction not found or unauthorized.")
            job_id = await conn.fetchval(
                """
                INSERT INTO public.background_jobs (owner_id, dataset_id, job_type, status, progress_pct, payload)
                VALUES ($1, $2, 'shap_explanation', 'queued', 0, $3::jsonb)
                RETURNING id
                """,
                current_user.user_id,
                tx_ds,
                json.dumps(
                    {
                        "transaction_id": str(transaction_id),
                        "include_shap": payload.include_shap,
                        "force_regenerate": payload.force_regenerate,
                    }
                ),
            )
        asyncio.create_task(
            execute_shap_explanation_job(
                pool,
                job_id,
                current_user.user_id,
                transaction_id,
                payload.force_regenerate,
            )
        )
        return {"queued": True, "job_id": str(job_id), "status": "queued", "transaction_id": str(transaction_id)}

    try:
        expl = await get_or_generate_prediction_explanation(
            pool,
            transaction_id=transaction_id,
            requester_id=current_user.user_id,
            include_shap=payload.include_shap,
            force_regenerate=payload.force_regenerate,
        )
        return {"queued": False, "explanation": expl}
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/predictions/{transaction_id}/explanations")
async def list_prediction_explanation_versions(
    transaction_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    """List persisted explanation versions for provenance & methodology auditing."""
    pool = _require_pool()
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT pe.id, pe.prediction_id, pe.model_id, pe.explanation_version,
                   pe.methodology, pe.status, pe.computation_runtime_ms, pe.created_at,
                   m.version_tag AS model_version
            FROM public.prediction_explanations pe
            JOIN public.ml_models m ON m.id = pe.model_id
            JOIN public.datasets d ON d.id = pe.dataset_id
            WHERE pe.transaction_id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            ORDER BY pe.created_at DESC
            """,
            transaction_id,
            current_user.user_id,
        )
    return {"transaction_id": str(transaction_id), "versions": [dict(r) for r in rows]}
