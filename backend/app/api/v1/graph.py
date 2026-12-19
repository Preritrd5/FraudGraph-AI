"""Graph Intelligence API returning shared CanonicalGraphDTO for 2D & 3D clients."""

from datetime import datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status

from app.db.postgres import db_manager
from app.graph.engine import graph_engine
from app.schemas.phase5 import GraphSnapshotRefreshRequest
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import write_rate_limiter
from app.services.analytics_service import resolve_target_dataset_id
from app.workers.job_runner import execute_graph_snapshot_job

router = APIRouter(prefix="/graph", tags=["Graph Intelligence"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


async def _resolve_account_canon(conn: Any, account_ref: str, dataset_id: UUID) -> str | None:
    ref = account_ref.strip()
    if not ref:
        return None
    try:
        account_uuid = UUID(ref)
    except ValueError:
        return await conn.fetchval(
            "SELECT canonical_account_id FROM public.accounts WHERE canonical_account_id = $1 AND dataset_id = $2",
            ref,
            dataset_id,
        )
    return await conn.fetchval(
        "SELECT canonical_account_id FROM public.accounts WHERE id = $1 AND dataset_id = $2",
        account_uuid,
        dataset_id,
    )


@router.get("/explore")
async def explore_financial_graph(
    dataset_id: UUID | None = None,
    seed_account_id: str | None = None,
    hops: int = Query(default=2, ge=1, le=3),
    max_nodes: int = Query(default=150, ge=10, le=300),
    max_edges: int = Query(default=600, ge=10, le=1200),
    min_risk_score: float = Query(default=0.0, ge=0.0, le=100.0),
    min_amount_usd: float = Query(default=0.0, ge=0.0),
    start_ts: datetime | None = None,
    end_ts: datetime | None = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id)
    if target_ds is None:
        raise HTTPException(status_code=404, detail="No active dataset found.")

    seed_canon: str | None = None
    if seed_account_id is not None and seed_account_id.strip():
        async with pool.acquire() as conn:
            seed_canon = await _resolve_account_canon(conn, seed_account_id, target_ds)
            if seed_canon is None:
                raise HTTPException(status_code=404, detail="Seed account not found.")

    cache = await graph_engine.get_or_build(target_ds)
    return graph_engine.query_subgraph(
        cache,
        seed_account_id=seed_canon,
        hops=hops,
        max_nodes=max_nodes,
        max_edges=max_edges,
        min_risk_score=min_risk_score,
        min_amount_usd=min_amount_usd,
        start_ts=start_ts.isoformat() if start_ts else None,
        end_ts=end_ts.isoformat() if end_ts else None,
    )


@router.get("/clusters")
async def get_graph_clusters(
    dataset_id: UUID | None = None,
    limit: int = Query(default=20, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id)
    if dataset_id is not None and target_ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    if target_ds is None:
        return {"dataset_id": None, "clusters": []}

    cache = await graph_engine.get_or_build(target_ds)
    clusters = graph_engine.get_clusters_summary(cache, limit=limit)
    return {
        "dataset_id": str(target_ds),
        "clusters": clusters,
        "total_communities": len(set(cache.communities.values())) if cache.communities else 0,
    }


@router.get("/paths")
async def trace_fund_paths(
    source_account_id: str,
    dataset_id: UUID | None = None,
    max_depth: int = Query(default=3, ge=1, le=4),
    max_paths: int = Query(default=15, ge=1, le=30),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id)
    if target_ds is None:
        raise HTTPException(status_code=404, detail="No active dataset found.")

    async with pool.acquire() as conn:
        src_canon = await _resolve_account_canon(conn, source_account_id, target_ds)
    if src_canon is None:
        raise HTTPException(status_code=404, detail="Source account not found.")

    cache = await graph_engine.get_or_build(target_ds)
    paths = graph_engine.trace_temporal_paths(
        cache,
        source_account_id=src_canon,
        max_depth=max_depth,
        max_paths=max_paths,
    )
    return {
        "dataset_id": str(target_ds),
        "source_account_id": str(source_account_id),
        "paths": paths,
    }


@router.post(
    "/snapshots/refresh",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(write_rate_limiter)],
)
async def refresh_graph_snapshot(
    payload: GraphSnapshotRefreshRequest,
    background_tasks: BackgroundTasks,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    target_ds = await resolve_target_dataset_id(pool, payload.dataset_id, user_id=current_user.user_id)
    if target_ds is None:
        raise HTTPException(status_code=404, detail="No active dataset found.")

    async with pool.acquire() as conn:
        job_id = await conn.fetchval(
            """
            INSERT INTO public.background_jobs (owner_id, dataset_id, job_type, status, progress_pct, payload)
            VALUES ($1, $2, 'graph_analytics', 'queued', 0, '{}'::jsonb)
            RETURNING id
            """,
            current_user.user_id,
            target_ds,
        )

    background_tasks.add_task(execute_graph_snapshot_job, pool, job_id, target_ds)
    return {"job_id": str(job_id), "dataset_id": str(target_ds), "status": "queued"}
