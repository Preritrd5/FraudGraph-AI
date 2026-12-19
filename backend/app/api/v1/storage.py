"""Private Supabase Storage signed URL & controlled deletion endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.schemas.storage import (
    SignedUrlRequest,
    SignedUrlResponse,
    StorageDeleteRequest,
)
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import storage_rate_limiter
from app.services.audit import record_audit_event
from app.services.supabase_client import get_service_supabase_client

router = APIRouter(prefix="/storage", tags=["Storage"])


def _assert_user_path_ownership(storage_path: str, user_id: str) -> None:
    if not storage_path.startswith(f"{user_id}/"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: object path is outside authenticated user ownership.",
        )


@router.post(
    "/signed-url",
    response_model=SignedUrlResponse,
    dependencies=[Depends(storage_rate_limiter)],
)
async def create_signed_download_url(
    payload: SignedUrlRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> SignedUrlResponse:
    _assert_user_path_ownership(payload.storage_path, str(current_user.user_id))
    try:
        sb = get_service_supabase_client()
        res = sb.storage.from_(payload.bucket).create_signed_url(
            payload.storage_path, payload.expires_in_seconds
        )
        signed_url = res.get("signedURL") or res.get("signedUrl") or res.get("signed_url")
        if not signed_url:
            raise RuntimeError("Missing signed URL in Storage response.")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Unable to issue signed URL ({type(exc).__name__}).",
        ) from exc

    return SignedUrlResponse(
        bucket=payload.bucket,
        storage_path=payload.storage_path,
        signed_url=signed_url,
        expires_in_seconds=payload.expires_in_seconds,
    )


@router.delete(
    "/object",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(storage_rate_limiter)],
)
async def delete_user_storage_object(
    payload: StorageDeleteRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> None:
    _assert_user_path_ownership(payload.storage_path, str(current_user.user_id))
    try:
        sb = get_service_supabase_client()
        sb.storage.from_(payload.bucket).remove([payload.storage_path])
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Storage deletion failed ({type(exc).__name__}).",
        ) from exc

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="storage_object",
        entity_id=f"{payload.bucket}/{payload.storage_path}",
        action="storage_object_deleted",
    )
