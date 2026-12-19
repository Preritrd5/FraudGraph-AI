"""Account Intelligence API endpoints (profiles, history, and 1-hop graph neighbors)."""

import json
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.db.postgres import db_manager
from app.graph.engine import graph_engine
from app.security.auth import AuthenticatedUser, get_current_user
from app.services.analytics_service import resolve_target_dataset_id

router = APIRouter(prefix="/accounts", tags=["Account Intelligence"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


@router.get("")
async def list_accounts(
    dataset_id: UUID | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    risk_tier: str | None = None,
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
        total = await conn.fetchval(
            """
            SELECT count(*) FROM public.accounts a
            WHERE a.dataset_id = $1
              AND ($2::text IS NULL OR a.risk_tier = $2)
              AND ($3::text IS NULL OR a.canonical_account_id ILIKE $3 OR COALESCE(a.entity_name, '') ILIKE $3)
            """,
            target_ds,
            risk_tier,
            search_pat,
        )
        rows = await conn.fetch(
            """
            SELECT a.id, a.dataset_id, a.canonical_account_id, a.bank_code, a.account_raw,
                   a.entity_name, a.total_in_tx, a.total_out_tx,
                   a.total_in_usd::float8, a.total_out_usd::float8,
                   a.self_loop_count, a.unique_counterparties,
                   a.cluster_id, a.account_risk_score::float8, a.risk_tier,
                   a.ato_shift_score::float8, a.last_tx_at
            FROM public.accounts a
            WHERE a.dataset_id = $1
              AND ($2::text IS NULL OR a.risk_tier = $2)
              AND ($3::text IS NULL OR a.canonical_account_id ILIKE $3 OR COALESCE(a.entity_name, '') ILIKE $3)
            ORDER BY a.account_risk_score DESC, a.total_out_usd DESC
            LIMIT $4 OFFSET $5
            """,
            target_ds,
            risk_tier,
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


@router.get("/{account_id}")
async def get_account_profile(
    account_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT a.*
            FROM public.accounts a
            JOIN public.datasets d ON d.id = a.dataset_id
            WHERE a.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            """,
            account_id,
            current_user.user_id,
        )
        if row is None:
            raise HTTPException(status_code=404, detail="Account not found.")
        open_alerts = await conn.fetchval(
            "SELECT count(*) FROM public.alerts WHERE account_id = $1 AND status != 'dismissed'",
            account_id,
        )

    data = dict(row)
    for dec_col in ("total_in_usd", "total_out_usd", "account_risk_score", "ato_shift_score"):
        if data.get(dec_col) is not None:
            data[dec_col] = float(data[dec_col])
    for jcol in ("behaviour_baseline", "graph_metrics"):
        if isinstance(data[jcol], str):
            data[jcol] = json.loads(data[jcol])
    data["open_alerts_count"] = int(open_alerts or 0)
    data["ato_limitation_note"] = (
        "Account takeover telemetry (IP, device fingerprint, authentication events) is absent "
        "in IBM AML HI-Small; behavioural shift indicators serve only as AML context proxies."
    )
    return data


@router.get("/{account_id}/transactions")
async def get_account_transactions(
    account_id: UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    offset = (page - 1) * page_size
    async with pool.acquire() as conn:
        acct_ok = await conn.fetchval(
            """
            SELECT a.id
            FROM public.accounts a
            JOIN public.datasets d ON d.id = a.dataset_id
            WHERE a.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            """,
            account_id,
            current_user.user_id,
        )
        if acct_ok is None:
            raise HTTPException(status_code=404, detail="Account not found.")
        active_model_id = await conn.fetchval(
            "SELECT id FROM public.ml_models WHERE is_active = true LIMIT 1"
        )
        total = await conn.fetchval(
            "SELECT count(*) FROM public.transactions WHERE from_account_id = $1 OR to_account_id = $1",
            account_id,
        )
        rows = await conn.fetch(
            """
            SELECT t.id, t.tx_external_id, t.source_row_index, t.tx_timestamp,
                   t.from_account_id, t.to_account_id,
                   fa.canonical_account_id AS canonical_from,
                   ta.canonical_account_id AS canonical_to,
                   t.amount_paid::float8, t.payment_currency,
                   t.amount_paid_usd::float8, t.payment_format,
                   t.is_self_loop, t.is_cross_bank, t.is_cross_currency,
                   p.raw_anomaly_score, p.composite_risk_score::float8, p.is_flagged
            FROM public.transactions t
            JOIN public.accounts fa ON fa.id = t.from_account_id
            JOIN public.accounts ta ON ta.id = t.to_account_id
            LEFT JOIN public.predictions p ON p.transaction_id = t.id AND p.model_id = $2
            WHERE t.from_account_id = $1 OR t.to_account_id = $1
            ORDER BY t.tx_timestamp DESC, t.source_row_index DESC
            LIMIT $3 OFFSET $4
            """,
            account_id,
            active_model_id,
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


@router.get("/{account_id}/neighbors")
async def get_account_neighbors(
    account_id: UUID,
    hops: int = Query(default=1, ge=1, le=2),
    max_nodes: int = Query(default=120, ge=10, le=300),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        acct = await conn.fetchrow(
            """
            SELECT a.dataset_id, a.canonical_account_id
            FROM public.accounts a
            JOIN public.datasets d ON d.id = a.dataset_id
            WHERE a.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            """,
            account_id,
            current_user.user_id,
        )
    if acct is None:
        raise HTTPException(status_code=404, detail="Account not found.")

    cache = await graph_engine.get_or_build(acct["dataset_id"])
    return graph_engine.query_subgraph(
        cache,
        seed_account_id=acct["canonical_account_id"],
        hops=hops,
        max_nodes=max_nodes,
        max_edges=min(600, max_nodes * 5),
    )
