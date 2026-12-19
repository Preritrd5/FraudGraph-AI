"""Pydantic schemas for persistent background job metadata and replay sessions."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID
from pydantic import BaseModel, Field


class BackgroundJobCreateRequest(BaseModel):
    dataset_id: UUID | None = None
    job_type: Literal[
        "dataset_ingestion",
        "dataset_preprocessing",
        "ml_training",
        "ml_evaluation",
        "graph_analytics",
        "shap_explanation",
        "report_generation",
    ]
    payload: dict[str, Any] = Field(default_factory=dict)


class BackgroundJobResponse(BaseModel):
    id: UUID
    owner_id: UUID
    dataset_id: UUID | None
    job_type: str
    status: str
    progress_pct: int
    payload: dict[str, Any]
    result_summary: dict[str, Any] | None
    error_message: str | None
    retry_count: int
    started_at: datetime | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ReplaySessionCreateRequest(BaseModel):
    dataset_id: UUID
    speed_multiplier: Literal[1.0, 2.0, 5.0, 10.0, 25.0] = 1.0
    start_row_index: int = Field(default=0, ge=0)
    end_row_index: int = Field(default=0, ge=0)


class ReplaySessionResponse(BaseModel):
    id: UUID
    dataset_id: UUID
    model_id: UUID | None
    initiated_by: UUID
    status: str
    speed_multiplier: float
    start_row_index: int
    current_row_index: int
    end_row_index: int
    processed_count: int
    alerts_generated: int
    failure_reason: str | None
    created_at: datetime
    updated_at: datetime
