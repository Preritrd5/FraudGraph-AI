"""Persistent background job metadata endpoints (execution scheduled for Phase 5+)."""

import json
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.db.postgres import db_manager
from app.schemas.jobs import BackgroundJobCreateRequest, BackgroundJobResponse
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import write_rate_limiter

router = APIRouter(prefix="/jobs", tags=["Background Jobs"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


def _row_to_job(row) -> BackgroundJobResponse:
    data = dict(row)
    for k in ("payload", "result_summary"):
        if isinstance(data[k], str):
            data[k] = json.loads(data[k])
    return BackgroundJobResponse(**data)


@router.get("", response_model=list[BackgroundJobResponse])
async def list_jobs(
    limit: int = Query(default=25, ge=1, le=100),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[BackgroundJobResponse]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT id, owner_id, dataset_id, job_type, status, progress_pct,
                   payload, result_summary, error_message, retry_count,
                   started_at, completed_at, created_at, updated_at
            FROM public.background_jobs
            WHERE owner_id = $1
            ORDER BY created_at DESC
            LIMIT $2
            """,
            current_user.user_id,
            limit,
        )
    return [_row_to_job(r) for r in rows]


@router.post(
    "",
    response_model=BackgroundJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(write_rate_limiter)],
)
async def queue_background_job(
    payload: BackgroundJobCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> BackgroundJobResponse:
    pool = _require_pool()
    async with pool.acquire() as conn:
        if payload.dataset_id is not None:
            ds_ok = await conn.fetchval(
                "SELECT 1 FROM public.datasets WHERE id = $1 AND (is_shared = true OR uploaded_by = $2)",
                payload.dataset_id,
                current_user.user_id,
            )
            if ds_ok is None:
                raise HTTPException(status_code=404, detail="Authorized dataset not found.")
        row = await conn.fetchrow(
            """
            INSERT INTO public.background_jobs (owner_id, dataset_id, job_type, status, progress_pct, payload)
            VALUES ($1, $2, $3, 'queued', 0, $4::jsonb)
            RETURNING id, owner_id, dataset_id, job_type, status, progress_pct,
                      payload, result_summary, error_message, retry_count,
                      started_at, completed_at, created_at, updated_at
            """,
            current_user.user_id,
            payload.dataset_id,
            payload.job_type,
            json.dumps(payload.payload),
        )
    return _row_to_job(row)


@router.get("/{job_id}", response_model=BackgroundJobResponse)
async def get_job(
    job_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> BackgroundJobResponse:
    pool = _require_pool()
    async with pool.acquire() as conn:
        if payload.dataset_id is not None:
            ds_ok = await conn.fetchval(
                "SELECT 1 FROM public.datasets WHERE id = $1 AND (is_shared = true OR uploaded_by = $2)",
                payload.dataset_id,
                current_user.user_id,
            )
            if ds_ok is None:
                raise HTTPException(status_code=404, detail="Authorized dataset not found.")
        row = await conn.fetchrow(
            """
            SELECT id, owner_id, dataset_id, job_type, status, progress_pct,
                   payload, result_summary, error_message, retry_count,
                   started_at, completed_at, created_at, updated_at
            FROM public.background_jobs
            WHERE id = $1 AND owner_id = $2
            """,
            job_id,
            current_user.user_id,
        )
    if row is None:
        raise HTTPException(status_code=404, detail="Background job not found.")
    return _row_to_job(row)
