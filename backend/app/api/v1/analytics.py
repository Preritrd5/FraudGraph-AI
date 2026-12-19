"""Intelligence Dashboard real-data analytics API endpoints."""

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.db.postgres import db_manager
from app.security.auth import AuthenticatedUser, get_current_user
from app.services.analytics_service import (
    get_clusters_analytics,
    get_dashboard_summary,
    get_risk_distribution,
    get_risk_trends,
    resolve_target_dataset_id,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


@router.get("/summary")
async def analytics_summary(
    dataset_id: UUID | None = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    if dataset_id is not None and await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id) is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    return await get_dashboard_summary(pool, dataset_id, user_id=current_user.user_id)


@router.get("/trends")
async def analytics_trends(
    dataset_id: UUID | None = None,
    bucket_hours: int = Query(default=6, ge=1, le=24),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    if dataset_id is not None and await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id) is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    items = await get_risk_trends(pool, dataset_id, bucket_hours=bucket_hours, user_id=current_user.user_id)
    return {"bucket_hours": bucket_hours, "items": items}


@router.get("/risk-distribution")
async def analytics_risk_distribution(
    dataset_id: UUID | None = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    if dataset_id is not None and await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id) is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    return await get_risk_distribution(pool, dataset_id, user_id=current_user.user_id)


@router.get("/clusters")
async def analytics_clusters(
    dataset_id: UUID | None = None,
    limit: int = Query(default=15, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    if dataset_id is not None and await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id) is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    return await get_clusters_analytics(pool, dataset_id, limit=limit, user_id=current_user.user_id)
