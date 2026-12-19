"""Persistent Historical Transaction Replay endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.db.postgres import db_manager
from app.schemas.jobs import ReplaySessionCreateRequest, ReplaySessionResponse
from app.schemas.phase5 import ReplaySpeedUpdateRequest
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import write_rate_limiter
from app.services.replay_service import replay_manager

router = APIRouter(prefix="/replay", tags=["Replay"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


@router.get("/sessions", response_model=list[ReplaySessionResponse])
async def list_replay_sessions(
    limit: int = Query(default=20, ge=1, le=100),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[ReplaySessionResponse]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT id, dataset_id, model_id, initiated_by, status, speed_multiplier::float8,
                   start_row_index, current_row_index, end_row_index,
                   processed_count, alerts_generated, failure_reason,
                   created_at, updated_at
            FROM public.replay_sessions
            WHERE initiated_by = $1
            ORDER BY created_at DESC
            LIMIT $2
            """,
            current_user.user_id,
            limit,
        )
    return [ReplaySessionResponse(**dict(r)) for r in rows]


@router.post(
    "/sessions",
    response_model=ReplaySessionResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(write_rate_limiter)],
)
async def create_replay_session(
    payload: ReplaySessionCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ReplaySessionResponse:
    pool = _require_pool()
    async with pool.acquire() as conn:
        ds = await conn.fetchrow(
            "SELECT id FROM public.datasets WHERE id = $1 AND (is_shared = true OR uploaded_by = $2)",
            payload.dataset_id,
            current_user.user_id,
        )
        if ds is None:
            raise HTTPException(status_code=404, detail="Authorized dataset not found.")

        row = await conn.fetchrow(
            """
            INSERT INTO public.replay_sessions (
              dataset_id, initiated_by, status, speed_multiplier,
              start_row_index, current_row_index, end_row_index
            )
            VALUES ($1, $2, 'idle', $3, $4, $4, $5)
            RETURNING id, dataset_id, model_id, initiated_by, status, speed_multiplier::float8,
                      start_row_index, current_row_index, end_row_index,
                      processed_count, alerts_generated, failure_reason,
                      created_at, updated_at
            """,
            payload.dataset_id,
            current_user.user_id,
            payload.speed_multiplier,
            payload.start_row_index,
            payload.end_row_index,
        )
    return ReplaySessionResponse(**dict(row))


@router.get("/sessions/{session_id}", response_model=ReplaySessionResponse)
async def get_replay_session(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ReplaySessionResponse:
    pool = _require_pool()
    try:
        sess = await replay_manager.get_session(pool, session_id, current_user.user_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ReplaySessionResponse(**sess)


@router.post("/sessions/{session_id}/start", response_model=ReplaySessionResponse, dependencies=[Depends(write_rate_limiter)])
async def start_replay_session(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ReplaySessionResponse:
    pool = _require_pool()
    try:
        sess = await replay_manager.start_or_resume(pool, session_id, current_user.user_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return ReplaySessionResponse(**sess)


@router.post("/sessions/{session_id}/pause", response_model=ReplaySessionResponse, dependencies=[Depends(write_rate_limiter)])
async def pause_replay_session(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ReplaySessionResponse:
    pool = _require_pool()
    try:
        sess = await replay_manager.pause(pool, session_id, current_user.user_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ReplaySessionResponse(**sess)


@router.post("/sessions/{session_id}/resume", response_model=ReplaySessionResponse, dependencies=[Depends(write_rate_limiter)])
async def resume_replay_session(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ReplaySessionResponse:
    pool = _require_pool()
    try:
        sess = await replay_manager.start_or_resume(pool, session_id, current_user.user_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return ReplaySessionResponse(**sess)


@router.post("/sessions/{session_id}/stop", response_model=ReplaySessionResponse, dependencies=[Depends(write_rate_limiter)])
async def stop_replay_session(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ReplaySessionResponse:
    pool = _require_pool()
    try:
        sess = await replay_manager.stop(pool, session_id, current_user.user_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ReplaySessionResponse(**sess)


@router.post("/sessions/{session_id}/reset", response_model=ReplaySessionResponse, dependencies=[Depends(write_rate_limiter)])
async def reset_replay_session(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ReplaySessionResponse:
    pool = _require_pool()
    try:
        sess = await replay_manager.reset(pool, session_id, current_user.user_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ReplaySessionResponse(**sess)


@router.patch("/sessions/{session_id}/speed", response_model=ReplaySessionResponse, dependencies=[Depends(write_rate_limiter)])
async def update_replay_speed(
    session_id: UUID,
    payload: ReplaySpeedUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ReplaySessionResponse:
    pool = _require_pool()
    try:
        sess = await replay_manager.set_speed(pool, session_id, current_user.user_id, payload.speed_multiplier)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return ReplaySessionResponse(**sess)
