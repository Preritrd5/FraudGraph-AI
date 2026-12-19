"""Transaction Monitoring API endpoints (paginated feed & transaction detail)."""

import json
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.db.postgres import db_manager
from app.security.auth import AuthenticatedUser, get_current_user
from app.services.analytics_service import resolve_target_dataset_id

router = APIRouter(prefix="/transactions", tags=["Transaction Monitor"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


@router.get("")
async def list_transactions(
    dataset_id: UUID | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    flagged_only: bool = False,
    min_risk_score: float = Query(default=0.0, ge=0.0, le=100.0),
    payment_format: str | None = None,
    currency: str | None = None,
    search: str | None = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id)
    if dataset_id is not None and target_ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    if target_ds is None:
        return {"items": [], "total": 0, "page": page, "page_size": page_size, "has_next": False}

    offset = (page - 1) * page_size
    search_pat = f"%{search.strip()}%" if search and search.strip() else None

    async with pool.acquire() as conn:
        active_model_id = await conn.fetchval(
            "SELECT id FROM public.ml_models WHERE is_active = true LIMIT 1"
        )
        total = await conn.fetchval(
            """
            SELECT count(*)
            FROM public.transactions t
            JOIN public.accounts fa ON fa.id = t.from_account_id
            JOIN public.accounts ta ON ta.id = t.to_account_id
            LEFT JOIN public.predictions p ON p.transaction_id = t.id AND p.model_id = $2
            WHERE t.dataset_id = $1
              AND ($3::boolean = false OR p.is_flagged = true)
              AND ($4::float8 <= 0 OR COALESCE(p.composite_risk_score::float8, 0.0) >= $4)
              AND ($5::text IS NULL OR t.payment_format = $5)
              AND ($6::text IS NULL OR t.payment_currency = $6)
              AND ($7::text IS NULL OR fa.canonical_account_id ILIKE $7 OR ta.canonical_account_id ILIKE $7)
            """,
            target_ds,
            active_model_id,
            flagged_only,
            min_risk_score,
            payment_format,
            currency,
            search_pat,
        )
        rows = await conn.fetch(
            """
            SELECT t.id, t.dataset_id, t.tx_external_id, t.source_row_index, t.tx_timestamp,
                   t.from_account_id, t.to_account_id,
                   fa.canonical_account_id AS canonical_from,
                   ta.canonical_account_id AS canonical_to,
                   t.from_bank_code, t.to_bank_code,
                   t.amount_paid::float8, t.payment_currency,
                   t.amount_received::float8, t.receiving_currency,
                   t.amount_paid_usd::float8, t.payment_format,
                   t.is_self_loop, t.is_cross_bank, t.is_cross_currency,
                   t.ingestion_source,
                   p.raw_anomaly_score, p.composite_risk_score::float8,
                   p.is_flagged, p.is_uncertain_boundary
            FROM public.transactions t
            JOIN public.accounts fa ON fa.id = t.from_account_id
            JOIN public.accounts ta ON ta.id = t.to_account_id
            LEFT JOIN public.predictions p ON p.transaction_id = t.id AND p.model_id = $2
            WHERE t.dataset_id = $1
              AND ($3::boolean = false OR p.is_flagged = true)
              AND ($4::float8 <= 0 OR COALESCE(p.composite_risk_score::float8, 0.0) >= $4)
              AND ($5::text IS NULL OR t.payment_format = $5)
              AND ($6::text IS NULL OR t.payment_currency = $6)
              AND ($7::text IS NULL OR fa.canonical_account_id ILIKE $7 OR ta.canonical_account_id ILIKE $7)
            ORDER BY t.tx_timestamp DESC, t.source_row_index DESC
            LIMIT $8 OFFSET $9
            """,
            target_ds,
            active_model_id,
            flagged_only,
            min_risk_score,
            payment_format,
            currency,
            search_pat,
            page_size,
            offset,
        )

    items = [dict(r) for r in rows]
    return {
        "items": items,
        "total": int(total),
        "page": page,
        "page_size": page_size,
        "has_next": (offset + len(items)) < int(total),
    }


@router.get("/{transaction_id}")
async def get_transaction_detail(
    transaction_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        active_model_id = await conn.fetchval(
            "SELECT id FROM public.ml_models WHERE is_active = true LIMIT 1"
        )
        row = await conn.fetchrow(
            """
            SELECT t.id, t.dataset_id, t.tx_external_id, t.source_row_index, t.tx_timestamp,
                   t.from_account_id, t.to_account_id,
                   fa.canonical_account_id AS canonical_from, fa.entity_name AS from_entity_name,
                   fa.account_risk_score::float8 AS from_risk_score, fa.risk_tier AS from_risk_tier,
                   ta.canonical_account_id AS canonical_to, ta.entity_name AS to_entity_name,
                   ta.account_risk_score::float8 AS to_risk_score, ta.risk_tier AS to_risk_tier,
                   t.from_bank_code, t.to_bank_code,
                   t.amount_paid::float8, t.payment_currency,
                   t.amount_received::float8, t.receiving_currency,
                   t.amount_paid_usd::float8, t.amount_received_usd::float8, t.payment_format,
                   t.is_self_loop, t.is_cross_bank, t.is_cross_currency, t.ingestion_source,
                   p.id AS prediction_id, p.raw_anomaly_score, p.composite_risk_score::float8,
                   p.is_flagged, p.is_uncertain_boundary, p.inference_latency_ms,
                   p.statistical_deviations, p.perturbation_sensitivity,
                   a.id AS alert_id, a.severity AS alert_severity, a.status AS alert_status
            FROM public.transactions t
            JOIN public.datasets d ON d.id = t.dataset_id
            JOIN public.accounts fa ON fa.id = t.from_account_id
            JOIN public.accounts ta ON ta.id = t.to_account_id
            LEFT JOIN public.predictions p ON p.transaction_id = t.id AND p.model_id = $2
            LEFT JOIN public.alerts a ON a.transaction_id = t.id
            WHERE t.id = $1 AND (d.is_shared = true OR d.uploaded_by = $3)
            """,
            transaction_id,
            active_model_id,
            current_user.user_id,
        )
    if row is None:
        raise HTTPException(status_code=404, detail="Transaction not found.")
    data = dict(row)
    for jf in ("statistical_deviations", "perturbation_sensitivity"):
        if isinstance(data[jf], str):
            data[jf] = json.loads(data[jf])
    return data
