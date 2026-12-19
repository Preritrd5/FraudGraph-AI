"""Dataset metadata registration and controlled Storage upload preparation endpoints."""

import json
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.db.postgres import db_manager
from app.schemas.datasets import (
    DatasetCreateRequest,
    DatasetResponse,
    DatasetUploadPrepareRequest,
    DatasetUploadPrepareResponse,
    PaginatedDatasetsResponse,
)
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import storage_rate_limiter, write_rate_limiter
from app.services.audit import record_audit_event
from app.services.supabase_client import get_service_supabase_client

router = APIRouter(prefix="/datasets", tags=["Datasets"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


@router.get("", response_model=PaginatedDatasetsResponse)
async def list_datasets(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PaginatedDatasetsResponse:
    pool = _require_pool()
    offset = (page - 1) * page_size
    async with pool.acquire() as conn:
        total = await conn.fetchval(
            "SELECT count(*) FROM public.datasets WHERE is_shared = true OR uploaded_by = $1",
            current_user.user_id,
        )
        rows = await conn.fetch(
            """
            SELECT id, uploaded_by, name, source_type, is_shared, storage_path, sha256_hash,
                   file_size_bytes, total_rows, operational_rows, illicit_count,
                   validation_status, processing_status, quality_summary, is_active,
                   created_at, updated_at
            FROM public.datasets
            WHERE is_shared = true OR uploaded_by = $1
            ORDER BY created_at DESC
            LIMIT $2 OFFSET $3
            """,
            current_user.user_id,
            page_size,
            offset,
        )
    items = [
        DatasetResponse(
            **{
                **dict(r),
                "quality_summary": json.loads(r["quality_summary"])
                if isinstance(r["quality_summary"], str)
                else dict(r["quality_summary"]),
            }
        )
        for r in rows
    ]
    return PaginatedDatasetsResponse(
        items=items,
        total=int(total),
        page=page,
        page_size=page_size,
        has_next=(offset + len(items)) < int(total),
    )


@router.get("/{dataset_id}", response_model=DatasetResponse)
async def get_dataset(
    dataset_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> DatasetResponse:
    pool = _require_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT id, uploaded_by, name, source_type, is_shared, storage_path, sha256_hash,
                   file_size_bytes, total_rows, operational_rows, illicit_count,
                   validation_status, processing_status, quality_summary, is_active,
                   created_at, updated_at
            FROM public.datasets
            WHERE id = $1 AND (is_shared = true OR uploaded_by = $2)
            """,
            dataset_id,
            current_user.user_id,
        )
    if row is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    data = dict(row)
    if isinstance(data["quality_summary"], str):
        data["quality_summary"] = json.loads(data["quality_summary"])
    return DatasetResponse(**data)


@router.get("/{dataset_id}/quality")
async def get_dataset_quality(
    dataset_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    pool = _require_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT id, name, source_type, total_rows, operational_rows, illicit_count,
                   validation_status, processing_status, min_timestamp, max_timestamp,
                   train_cutoff_ts, val_cutoff_ts, quality_summary
            FROM public.datasets
            WHERE id = $1 AND (is_shared = true OR uploaded_by = $2)
            """,
            dataset_id,
            current_user.user_id,
        )
    if row is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    data = dict(row)
    if isinstance(data["quality_summary"], str):
        data["quality_summary"] = json.loads(data["quality_summary"])
    return data


@router.post(
    "/upload-prepare",
    response_model=DatasetUploadPrepareResponse,
    dependencies=[Depends(storage_rate_limiter)],
)
async def prepare_dataset_upload(
    payload: DatasetUploadPrepareRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> DatasetUploadPrepareResponse:
    safe_path = f"{current_user.user_id}/{uuid4().hex}_{payload.filename}"
    try:
        sb = get_service_supabase_client()
        signed = sb.storage.from_("datasets").create_signed_upload_url(safe_path)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to prepare Storage upload URL ({type(exc).__name__}).",
        ) from exc

    return DatasetUploadPrepareResponse(
        storage_path=safe_path,
        signed_upload_url=signed["signed_url"] if "signed_url" in signed else signed["signedUrl"],
        token=signed["token"],
    )


@router.post(
    "",
    response_model=DatasetResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(write_rate_limiter)],
)
async def register_dataset_metadata(
    payload: DatasetCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> DatasetResponse:
    pool = _require_pool()
    if payload.storage_path and not payload.storage_path.startswith(f"{current_user.user_id}/"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Dataset storage path must reside inside the authenticated user's prefix.",
        )

    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            INSERT INTO public.datasets (
              uploaded_by, name, source_type, is_shared, storage_path,
              sha256_hash, file_size_bytes, total_rows, validation_status,
              processing_status, quality_summary
            )
            VALUES ($1, $2, $3, false, $4, $5, $6, $7, 'pending', 'registered', $8::jsonb)
            RETURNING id, uploaded_by, name, source_type, is_shared, storage_path, sha256_hash,
                      file_size_bytes, total_rows, operational_rows, illicit_count,
                      validation_status, processing_status, quality_summary, is_active,
                      created_at, updated_at
            """,
            current_user.user_id,
            payload.name.strip(),
            payload.source_type,
            payload.storage_path,
            payload.sha256_hash,
            payload.file_size_bytes,
            payload.total_rows,
            json.dumps(payload.quality_summary),
        )

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="dataset",
        entity_id=str(row["id"]),
        action="dataset_registered",
        metadata={"source_type": payload.source_type, "file_size_bytes": payload.file_size_bytes},
    )
    data = dict(row)
    if isinstance(data["quality_summary"], str):
        data["quality_summary"] = json.loads(data["quality_summary"])
    return DatasetResponse(**data)


@router.get("/{dataset_id}/quality")
async def get_dataset_quality(
    dataset_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict:
    pool = _require_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT id, name, source_type, total_rows, operational_rows, illicit_count,
                   validation_status, processing_status, min_timestamp, max_timestamp,
                   train_cutoff_ts, val_cutoff_ts, quality_summary
            FROM public.datasets
            WHERE id = $1 AND (is_shared = true OR uploaded_by = $2)
            """,
            dataset_id,
            current_user.user_id,
        )
    if row is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    data = dict(row)
    if isinstance(data["quality_summary"], str):
        data["quality_summary"] = json.loads(data["quality_summary"])
    return data
