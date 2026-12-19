"""Pydantic schemas for private Supabase Storage signed URL operations."""

from typing import Literal
from pydantic import BaseModel, Field, field_validator


class SignedUrlRequest(BaseModel):
    bucket: Literal["datasets", "evidence", "reports"]
    storage_path: str = Field(..., min_length=3, max_length=300)
    expires_in_seconds: int = Field(default=120, ge=30, le=600)

    @field_validator("storage_path")
    @classmethod
    def validate_path(cls, v: str) -> str:
        clean = v.strip().lstrip("/")
        if ".." in clean or "\\" in clean:
            raise ValueError("Invalid storage path.")
        return clean


class SignedUrlResponse(BaseModel):
    bucket: str
    storage_path: str
    signed_url: str
    expires_in_seconds: int


class StorageDeleteRequest(BaseModel):
    bucket: Literal["datasets", "evidence", "reports"]
    storage_path: str = Field(..., min_length=3, max_length=300)

    @field_validator("storage_path")
    @classmethod
    def validate_path(cls, v: str) -> str:
        clean = v.strip().lstrip("/")
        if ".." in clean or "\\" in clean:
            raise ValueError("Invalid storage path.")
        return clean
