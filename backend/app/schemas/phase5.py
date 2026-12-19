"""Pydantic schemas for Phase 5 ML Laboratory, Inference, Graph, Alerts, and Analytics APIs."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID
from pydantic import BaseModel, Field


class MlExperimentCreateRequest(BaseModel):
    dataset_id: UUID | None = None
    name: str = Field(..., min_length=3, max_length=160)
    algorithm: Literal["one_class_svm", "isolation_forest", "lof"]
    feature_tier: Literal["tier1_tx", "tier2_behaviour", "tier3_graph"]
    normal_sample_limit: int = Field(default=10_000, ge=100, le=50_000)
    random_seed: int = Field(default=42, ge=0, le=999_999)
    hyperparameters: dict[str, Any] = Field(default_factory=dict)
    activate: bool = False


class LiveTransactionInferenceRequest(BaseModel):
    dataset_id: UUID | None = None
    tx_timestamp: datetime | None = None
    from_bank_code: str = Field(..., min_length=1, max_length=32)
    from_account_raw: str = Field(..., min_length=1, max_length=64)
    to_bank_code: str = Field(..., min_length=1, max_length=32)
    to_account_raw: str = Field(..., min_length=1, max_length=64)
    amount_paid: float = Field(..., gt=0)
    payment_currency: str = Field(..., min_length=2, max_length=40)
    amount_received: float = Field(..., gt=0)
    receiving_currency: str = Field(..., min_length=2, max_length=40)
    payment_format: str = Field(..., min_length=2, max_length=40)
    persist_simulated: bool = False


class BatchInferenceRequest(BaseModel):
    dataset_id: UUID | None = None
    transaction_ids: list[UUID] = Field(..., min_length=1, max_length=200)
    model_id: UUID | None = None


class AlertReviewRequest(BaseModel):
    verdict: Literal["confirmed_suspicious", "false_positive", "uncertain"]
    status_override: Literal["acknowledged", "under_review", "escalated", "dismissed"] | None = None
    rationale: str | None = Field(default=None, max_length=2000)


class ReplaySpeedUpdateRequest(BaseModel):
    speed_multiplier: Literal[1.0, 2.0, 5.0, 10.0, 25.0]


class GraphSnapshotRefreshRequest(BaseModel):
    dataset_id: UUID | None = None
