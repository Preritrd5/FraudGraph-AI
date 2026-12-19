"""Pydantic schemas for dataset metadata and controlled upload preparation."""

from datetime import datetime
import re
from typing import Any, Literal
from uuid import UUID
from pydantic import BaseModel, Field, field_validator

SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9._-]{1,120}$")
SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")
MAX_FREE_TIER_UPLOAD_BYTES = 47_185_920  # 45 MiB safety cap below 50 MB Supabase Free-Tier cap


class DatasetCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=180)
    source_type: Literal["ibm_aml_hi_small", "ibm_aml_li_small", "custom_csv", "custom_parquet"]
    storage_path: str | None = Field(default=None, max_length=300)
    sha256_hash: str
    file_size_bytes: int = Field(..., gt=0, le=MAX_FREE_TIER_UPLOAD_BYTES)
    total_rows: int = Field(default=0, ge=0)
    quality_summary: dict[str, Any] = Field(default_factory=dict)

    @field_validator("sha256_hash")
    @classmethod
    def validate_sha256(cls, v: str) -> str:
        if not SHA256_RE.match(v):
            raise ValueError("sha256_hash must be a valid 64-character hex SHA-256 digest.")
        return v.lower()


class DatasetUploadPrepareRequest(BaseModel):
    filename: str = Field(..., min_length=3, max_length=120)
    content_type: Literal["text/csv", "application/csv", "application/octet-stream", "application/vnd.apache.parquet"]
    file_size_bytes: int = Field(..., gt=0, le=MAX_FREE_TIER_UPLOAD_BYTES)

    @field_validator("filename")
    @classmethod
    def validate_filename(cls, v: str) -> str:
        clean = v.strip()
        if not SAFE_FILENAME_RE.match(clean) or ".." in clean:
            raise ValueError("Filename must contain only safe alphanumeric, dot, underscore, or dash characters.")
        if not (clean.lower().endswith(".csv") or clean.lower().endswith(".parquet")):
            raise ValueError("Only .csv and .parquet dataset files are supported.")
        return clean


class DatasetUploadPrepareResponse(BaseModel):
    bucket: Literal["datasets"] = "datasets"
    storage_path: str
    signed_upload_url: str
    token: str
    max_size_bytes: int = MAX_FREE_TIER_UPLOAD_BYTES


class DatasetResponse(BaseModel):
    id: UUID
    uploaded_by: UUID
    name: str
    source_type: str
    is_shared: bool
    storage_path: str | None
    sha256_hash: str
    file_size_bytes: int
    total_rows: int
    operational_rows: int
    illicit_count: int
    validation_status: str
    processing_status: str
    quality_summary: dict[str, Any]
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PaginatedDatasetsResponse(BaseModel):
    items: list[DatasetResponse]
    total: int
    page: int
    page_size: int
    has_next: bool
