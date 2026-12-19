"""Authenticated FastAPI endpoints for the Gemini AI Assistant workspace & floating copilot."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse

from app.core.config import Settings, get_settings
from app.db.postgres import db_manager
from app.schemas.ai import (
    AiConversationDetailDTO,
    AiConversationSummaryDTO,
    AiStatusDTO,
    AiSuggestedQuestionDTO,
    ChatStreamRequest,
    ConversationCreateRequest,
    ConversationUpdateRequest,
)
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import write_rate_limiter
from app.services.ai_service import (
    PROMPT_VERSION,
    create_conversation,
    delete_conversation,
    get_conversation_detail,
    list_conversations,
    stream_assistant_reply,
    stream_coordinator,
    update_conversation,
)
from app.services.ai_tools import suggested_questions_for_context

router = APIRouter(prefix="/ai", tags=["AI Assistant"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


@router.get("/status", response_model=AiStatusDTO)
async def get_ai_status(
    current_user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> AiStatusDTO:
    key = settings.GEMINI_API_KEY.get_secret_value().strip()
    return AiStatusDTO(
        configured=bool(key),
        model=settings.GEMINI_MODEL,
        prompt_version=PROMPT_VERSION,
        max_input_chars=settings.GEMINI_MAX_INPUT_CHARS,
        rate_limit_per_min=settings.GEMINI_RATE_LIMIT_PER_MIN,
        streaming_supported=True,
        note="AI-generated insights require human analyst verification. Credentials remain strictly server-side.",
    )


@router.get("/suggestions", response_model=list[AiSuggestedQuestionDTO])
async def get_suggestions(
    context_type: str | None = Query(default="general"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[AiSuggestedQuestionDTO]:
    items = suggested_questions_for_context(context_type)
    return [AiSuggestedQuestionDTO(**item) for item in items]


@router.get("/conversations", response_model=list[AiConversationSummaryDTO])
async def list_ai_conversations(
    search: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=40, ge=1, le=100),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[AiConversationSummaryDTO]:
    pool = _require_pool()
    items = await list_conversations(pool, user_id=current_user.user_id, search=search, limit=limit)
    return [AiConversationSummaryDTO(**row) for row in items]


@router.post(
    "/conversations",
    response_model=AiConversationSummaryDTO,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(write_rate_limiter)],
)
async def create_ai_conversation(
    payload: ConversationCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AiConversationSummaryDTO:
    pool = _require_pool()
    created = await create_conversation(
        pool,
        user_id=current_user.user_id,
        email=current_user.email,
        title=payload.title,
        context=payload.context,
    )
    return AiConversationSummaryDTO(**created)


@router.get("/conversations/{conversation_id}", response_model=AiConversationDetailDTO)
async def get_ai_conversation(
    conversation_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AiConversationDetailDTO:
    pool = _require_pool()
    detail = await get_conversation_detail(
        pool,
        user_id=current_user.user_id,
        conversation_id=conversation_id,
    )
    if detail is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    return detail


@router.patch(
    "/conversations/{conversation_id}",
    response_model=AiConversationSummaryDTO,
    dependencies=[Depends(write_rate_limiter)],
)
async def patch_ai_conversation(
    conversation_id: UUID,
    payload: ConversationUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AiConversationSummaryDTO:
    pool = _require_pool()
    updated = await update_conversation(
        pool,
        user_id=current_user.user_id,
        conversation_id=conversation_id,
        title=payload.title,
        context=payload.context,
        clear_context=payload.clear_context,
        archived=payload.archived,
    )
    if updated is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    return AiConversationSummaryDTO(**updated)


@router.delete(
    "/conversations/{conversation_id}",
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(write_rate_limiter)],
)
async def remove_ai_conversation(
    conversation_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    deleted = await delete_conversation(pool, user_id=current_user.user_id, conversation_id=conversation_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    return {"deleted": True, "conversation_id": str(conversation_id)}


@router.post("/chat/stream")
async def stream_ai_chat(
    request: Request,
    payload: ChatStreamRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> StreamingResponse:
    pool = _require_pool()
    generator = stream_assistant_reply(
        pool=pool,
        settings=settings,
        user_id=current_user.user_id,
        email=current_user.email,
        conversation_id=payload.conversation_id,
        message_text=payload.message,
        request_id=payload.request_id,
        context=payload.context,
        regenerate_message_id=payload.regenerate_message_id,
        is_disconnected=request.is_disconnected,
    )
    return StreamingResponse(
        generator,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/streams/{request_id}/cancel")
async def cancel_ai_stream(
    request_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    cancelled = await stream_coordinator.cancel_stream(
        user_id=current_user.user_id,
        request_id=request_id,
    )
    return {"cancelled": cancelled, "request_id": str(request_id)}
