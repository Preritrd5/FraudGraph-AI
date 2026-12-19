"""Genuine runtime health and readiness endpoints."""

from datetime import datetime, timezone
import logging

from fastapi import APIRouter, Depends, Query

from app.core.config import Settings, get_settings
from app.db.postgres import db_manager
from app.graph.engine import graph_engine
from app.ml.registry import model_registry
from app.schemas.health import HealthResponse

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Liveness & optional DB probe")
async def get_health(
    check_db: bool = Query(default=False, description="Run live PostgreSQL SELECT 1 probe"),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    creds = settings.credential_presence()
    db_status = "configured_unchecked" if creds["database_url"] else "unconfigured"
    tables_present = 0
    mode = db_manager.connection_mode

    if check_db:
        try:
            ok, info = await db_manager.check_connectivity()
            db_status = "connected" if ok else "degraded"
            tables_present = int(info.get("tables_present", 0))
            mode = str(info.get("mode", mode))
        except Exception as exc:
            logger.warning("Readiness DB probe failed: %s", type(exc).__name__)
            db_status = "unreachable"

    overall_status = "ok"
    if check_db and db_status in ("unreachable", "degraded"):
        overall_status = "degraded"

    return HealthResponse(
        status=overall_status,
        service=settings.APP_NAME,
        version="0.9.0-phase9",
        phase="Phase 9 ML, Graph, XAI & Investigation Platform",
        environment=settings.APP_ENV,
        database_status=db_status,
        connection_mode=mode,
        tables_present=tables_present,
        ml_model_loaded=model_registry.is_loaded(),
        graph_engine_ready=graph_engine.is_ready(),
        credentials_configured=creds,
        timestamp_utc=datetime.now(timezone.utc).isoformat(),
    )


@router.get("/health/ready", response_model=HealthResponse, summary="Live PostgreSQL readiness probe")
async def get_readiness(settings: Settings = Depends(get_settings)) -> HealthResponse:
    return await get_health(check_db=True, settings=settings)
