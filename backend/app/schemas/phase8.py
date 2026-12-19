"""Pydantic request & validation schemas for Phase 8 XAI, Review, Case, Evidence, Notes, and Report APIs."""

from __future__ import annotations

from typing import Any, Literal
from uuid import UUID
from pydantic import BaseModel, Field


CaseStatus = Literal[
    "open",
    "under_investigation",
    "in_review",
    "pending_review",
    "escalated",
    "resolved",
    "closed",
    "archived",
    "closed_confirmed",
    "closed_false_positive",
]

CasePriority = Literal["Low", "Medium", "High", "Critical"]

HumanReviewVerdict = Literal[
    "confirmed_suspicious",
    "false_positive",
    "uncertain",
    "pending_review",
    "under_review",
    "suspicious_further_investigation",
    "no_suspicious_evidence",
    "inconclusive",
    "review_completed",
]

EvidenceType = Literal[
    "transaction",
    "account",
    "alert",
    "prediction",
    "statistical_explanation",
    "model_explanation",
    "graph_finding",
    "graph_snapshot",
    "note",
    "file",
]


class ExplanationGenerateRequest(BaseModel):
    include_shap: bool = False
    async_job: bool = False
    force_regenerate: bool = False


class Phase8AlertReviewRequest(BaseModel):
    verdict: HumanReviewVerdict
    status_override: Literal["acknowledged", "under_review", "escalated", "dismissed"] | None = None
    rationale: str | None = Field(default=None, max_length=2500)
    evidence_references: list[str] = Field(default_factory=list, max_length=25)
    linked_case_id: UUID | None = None


class InvestigationCaseCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    objective: str | None = Field(default=None, max_length=2000)
    priority: CasePriority = "Medium"
    primary_account_id: UUID | None = None
    source_alert_id: UUID | None = None
    linked_transaction_ids: list[UUID] = Field(default_factory=list, max_length=50)
    linked_account_ids: list[UUID] = Field(default_factory=list, max_length=50)
    linked_alert_ids: list[UUID] = Field(default_factory=list, max_length=50)


class InvestigationCaseUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    objective: str | None = Field(default=None, max_length=2000)
    priority: CasePriority | None = None


class CaseStatusTransitionRequest(BaseModel):
    next_status: CaseStatus
    reason: str | None = Field(default=None, max_length=1500)


class CaseLinkRequest(BaseModel):
    entity_type: Literal["alert", "account", "transaction"]
    entity_id: UUID
    role: str = Field(default="subject", max_length=40)


class CaseEvidenceCreateRequest(BaseModel):
    evidence_type: EvidenceType
    reference_id: str | None = Field(default=None, max_length=200)
    caption: str = Field(..., min_length=2, max_length=1000)
    dataset_version: str | None = Field(default=None, max_length=120)
    model_version: str | None = Field(default=None, max_length=160)
    historical_context: dict[str, Any] = Field(default_factory=dict)
    snapshot_payload: dict[str, Any] | None = None
    storage_path: str | None = Field(default=None, max_length=500)


class CaseNoteCreateRequest(BaseModel):
    content_markdown: str = Field(..., min_length=1, max_length=10000)


class CaseNoteUpdateRequest(BaseModel):
    content_markdown: str = Field(..., min_length=1, max_length=10000)


class InvestigationReportCreateRequest(BaseModel):
    format: Literal["pdf", "markdown", "json"] = "pdf"
    include_shap_summary: bool = True
