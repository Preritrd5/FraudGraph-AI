"""Authenticated identity verification endpoint."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.db.postgres import db_manager
from app.schemas.profile import UserProfileResponse
from app.security.auth import AuthenticatedUser, get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/me", response_model=UserProfileResponse, summary="Return verified current investigator")
async def get_current_identity(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> UserProfileResponse:
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )

    async with db_manager.pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT id, email, display_name, created_at, updated_at
            FROM public.user_profiles
            WHERE id = $1
            """,
            current_user.user_id,
        )
        if row is None:
            # Defensive profile sync if user predated trigger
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
            await conn.execute(
                """
                INSERT INTO public.user_preferences (user_id)
                VALUES ($1) ON CONFLICT (user_id) DO NOTHING
                """,
                current_user.user_id,
            )

    return UserProfileResponse(**dict(row))
