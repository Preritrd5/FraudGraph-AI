"""User profile and persistent preferences endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.db.postgres import db_manager
from app.schemas.profile import (
    UserPreferencesResponse,
    UserPreferencesUpdate,
    UserProfileResponse,
    UserProfileUpdate,
)
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import write_rate_limiter
from app.services.audit import record_audit_event

router = APIRouter(tags=["Profile & Preferences"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


@router.get("/profile", response_model=UserProfileResponse)
async def get_profile(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> UserProfileResponse:
    pool = _require_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, email, display_name, created_at, updated_at FROM public.user_profiles WHERE id = $1",
            current_user.user_id,
        )
        if row is None:
            fallback_name = (current_user.email or "Investigator").split("@")[0][:120]
            row = await conn.fetchrow(
                """
                INSERT INTO public.user_profiles (id, email, display_name)
                VALUES ($1, $2, $3)
                ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email
                RETURNING id, email, display_name, created_at, updated_at
                """,
                current_user.user_id,
                current_user.email or f"{current_user.user_id}@local.invalid",
                fallback_name,
            )
    return UserProfileResponse(**dict(row))


@router.patch(
    "/profile",
    response_model=UserProfileResponse,
    dependencies=[Depends(write_rate_limiter)],
)
async def update_profile(
    payload: UserProfileUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> UserProfileResponse:
    pool = _require_pool()
    clean_name = payload.display_name.strip()
    if not clean_name:
        raise HTTPException(status_code=422, detail="Display name cannot be blank.")

    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            UPDATE public.user_profiles
            SET display_name = $2
            WHERE id = $1
            RETURNING id, email, display_name, created_at, updated_at
            """,
            current_user.user_id,
            clean_name,
        )
    if row is None:
        raise HTTPException(status_code=404, detail="User profile not found.")

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="user_profile",
        entity_id=str(current_user.user_id),
        action="profile_updated",
        metadata={"display_name_length": len(clean_name)},
    )
    return UserProfileResponse(**dict(row))


@router.get("/preferences", response_model=UserPreferencesResponse)
async def get_preferences(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> UserPreferencesResponse:
    pool = _require_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT user_id, theme, reduced_motion, default_graph_mode, graph_node_cap, updated_at
            FROM public.user_preferences
            WHERE user_id = $1
            """,
            current_user.user_id,
        )
        if row is None:
            await conn.execute(
                """
                INSERT INTO public.user_profiles (id, email, display_name)
                VALUES ($1, $2, $3)
                ON CONFLICT (id) DO NOTHING
                """,
                current_user.user_id,
                current_user.email or f"user_{str(current_user.user_id)[:8]}@local",
                (current_user.email or "Analyst").split("@")[0],
            )
            row = await conn.fetchrow(
                """
                INSERT INTO public.user_preferences (user_id)
                VALUES ($1)
                ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
                RETURNING user_id, theme, reduced_motion, default_graph_mode, graph_node_cap, updated_at
                """,
                current_user.user_id,
            )
    return UserPreferencesResponse(**dict(row))


@router.patch(
    "/preferences",
    response_model=UserPreferencesResponse,
    dependencies=[Depends(write_rate_limiter)],
)
async def update_preferences(
    payload: UserPreferencesUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> UserPreferencesResponse:
    pool = _require_pool()
    async with pool.acquire() as conn:
        existing = await conn.fetchrow(
            "SELECT user_id, theme, reduced_motion, default_graph_mode, graph_node_cap FROM public.user_preferences WHERE user_id = $1",
            current_user.user_id,
        )
        if existing is None:
            await conn.execute(
                "INSERT INTO public.user_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING",
                current_user.user_id,
            )
            existing = {
                "theme": "obsidian",
                "reduced_motion": False,
                "default_graph_mode": "3d",
                "graph_node_cap": 300,
            }

        row = await conn.fetchrow(
            """
            UPDATE public.user_preferences
            SET theme = $2,
                reduced_motion = $3,
                default_graph_mode = $4,
                graph_node_cap = $5
            WHERE user_id = $1
            RETURNING user_id, theme, reduced_motion, default_graph_mode, graph_node_cap, updated_at
            """,
            current_user.user_id,
            payload.theme if payload.theme is not None else existing["theme"],
            payload.reduced_motion if payload.reduced_motion is not None else existing["reduced_motion"],
            payload.default_graph_mode if payload.default_graph_mode is not None else existing["default_graph_mode"],
            payload.graph_node_cap if payload.graph_node_cap is not None else existing["graph_node_cap"],
        )

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="user_preferences",
        entity_id=str(current_user.user_id),
        action="preferences_updated",
        metadata=payload.model_dump(exclude_none=True),
    )
    return UserPreferencesResponse(**dict(row))
