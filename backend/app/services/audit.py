"""Append-only audit logging service writing to public.audit_logs."""

import json
import logging
from typing import Any
from uuid import UUID

from app.db.postgres import db_manager

logger = logging.getLogger(__name__)


async def record_audit_event(
    *,
    actor_id: UUID | None,
    entity_type: str,
    entity_id: str,
    action: str,
    metadata: dict[str, Any] | None = None,
) -> None:
    if db_manager.pool is None:
        return
    try:
        async with db_manager.pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO public.audit_logs (actor_id, entity_type, entity_id, action, metadata)
                VALUES ($1, $2, $3, $4, $5::jsonb)
                """,
                actor_id,
                entity_type,
                entity_id,
                action,
                json.dumps(metadata or {}),
            )
    except Exception as exc:
        logger.warning("Failed to persist audit event (%s): %s", action, type(exc).__name__)
