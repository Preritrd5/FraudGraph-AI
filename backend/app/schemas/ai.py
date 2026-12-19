"""Pydantic schemas for Gemini-powered FraudGraph AI Assistant."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

ContextType = Literal[
    "dashboard",
    "transactions",
    "transaction",
    "replay",
    "graph",
    "accounts",
    "account",
    "alerts",
    "alert",
    "explainability",
    "investigations",
    "case",
    "reports",
    "report",
    "datasets",
    "dataset",
    "ml_lab",
    "evaluation",
    "general",
]


class AssistantContextInput(BaseModel):
    context_type: ContextType = "general"
    context_id: str | None = Field(default=None, max_length=160)
    label: str | None = Field(default=None, max_length=200)
    route: str | None = Field(default=None, max_length=120)
    filters: dict[str, str | int | float | bool] | None = Field(default=None)


class EvidenceReferenceDTO(BaseModel):
    kind: str
    id: str
    label: str
    href: str
    scope: str | None = None


class ConversationCreateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    context: AssistantContextInput | None = None


class ConversationUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    context: AssistantContextInput | None = None
    clear_context: bool = False
    archived: bool | None = None


class ChatStreamRequest(BaseModel):
    conversation_id: UUID | None = None
    message: str = Field(..., min_length=1, max_length=4000)
    request_id: UUID | None = None
    context: AssistantContextInput | None = None
    regenerate_message_id: UUID | None = None


class AiMessageDTO(BaseModel):
    id: UUID
    conversation_id: UUID
    role: Literal["user", "assistant"]
    content: str
    context_metadata: dict[str, Any] = Field(default_factory=dict)
    verified_evidence_references: list[EvidenceReferenceDTO] = Field(default_factory=list)
    tool_calls_summary: list[dict[str, Any]] = Field(default_factory=list)
    generation_status: str
    model_identifier: str | None = None
    request_id: UUID | None = None
    prompt_tokens: int | None = None
    output_tokens: int | None = None
    error_code: str | None = None
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime


class AiConversationSummaryDTO(BaseModel):
    id: UUID
    title: str
    active_context_type: str | None = None
    active_context_id: str | None = None
    active_context_label: str | None = None
    last_message_at: datetime
    created_at: datetime
    updated_at: datetime
    message_count: int = 0
    last_message_preview: str | None = None


class AiConversationDetailDTO(BaseModel):
    conversation: AiConversationSummaryDTO
    messages: list[AiMessageDTO] = Field(default_factory=list)


class AiSuggestedQuestionDTO(BaseModel):
    label: str
    prompt: str
    context_type: str


class AiStatusDTO(BaseModel):
    configured: bool
    model: str
    prompt_version: str
    max_input_chars: int
    rate_limit_per_min: int
    streaming_supported: bool
    note: str
