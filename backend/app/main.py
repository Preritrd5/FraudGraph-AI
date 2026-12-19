"""FraudGraph AI FastAPI application entrypoint (Phase 5 ML & Graph Intelligence Engine)."""

import asyncio
from contextlib import asynccontextmanager
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.accounts import router as accounts_router
from app.api.v1.ai import router as ai_router
from app.api.v1.alerts import router as alerts_router
from app.api.v1.analytics import router as analytics_router
from app.api.v1.auth import router as auth_router
from app.api.v1.cases import router as cases_router
from app.api.v1.datasets import router as datasets_router
from app.api.v1.graph import router as graph_router
from app.api.v1.health import router as health_router
from app.api.v1.inference import router as inference_router
from app.api.v1.jobs import router as jobs_router
from app.api.v1.ml import router as ml_router
from app.api.v1.profile import router as profile_router
from app.api.v1.replay import router as replay_router
from app.api.v1.storage import router as storage_router
from app.api.v1.transactions import router as transactions_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.db.postgres import db_manager
from app.graph.engine import graph_engine
from app.ml.registry import model_registry
from app.security.auth import warm_jwks
from app.services.analytics_service import (
    get_clusters_analytics,
    get_dashboard_summary,
    get_risk_distribution,
    get_risk_trends,
    resolve_target_dataset_id,
)
from app.services.replay_service import replay_manager


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    warmup_task: asyncio.Task[None] | None = None
    for attempt in range(3):
        try:
            await db_manager.initialize(settings)
            if db_manager.pool is not None:
                break
        except Exception:
            if attempt < 2:
                await asyncio.sleep(2.0)

    if db_manager.pool is not None:
        try:
            await asyncio.to_thread(warm_jwks, settings)
        except Exception:
            pass
        try:
            await model_registry.load_model_by_id(db_manager.pool)
        except Exception:
            pass

        async def _bg_warmup() -> None:
            try:
                if db_manager.pool is not None:
                    ds_id = await resolve_target_dataset_id(db_manager.pool)
                    if ds_id is not None:
                        await get_dashboard_summary(db_manager.pool, ds_id)
                        await get_risk_trends(db_manager.pool, ds_id, 6)
                        await get_risk_distribution(db_manager.pool, ds_id)
                        await graph_engine.get_or_build(ds_id)
                        await get_clusters_analytics(db_manager.pool, ds_id, 8)
            except asyncio.CancelledError:
                pass
            except Exception:
                pass

        warmup_task = asyncio.create_task(_bg_warmup())
    try:
        yield
    finally:
        if warmup_task is not None and not warmup_task.done():
            warmup_task.cancel()
            await asyncio.gather(warmup_task, return_exceptions=True)
        await replay_manager.shutdown()
        await db_manager.close()


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.LOG_LEVEL)

    app = FastAPI(
        title=settings.APP_NAME,
        version="0.5.0-phase5",
        lifespan=lifespan,
        docs_url="/api/docs" if settings.APP_ENV == "development" else None,
        redoc_url=None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    )

    from starlette.datastructures import Headers, MutableHeaders
    from starlette.types import ASGIApp, Message, Receive, Scope, Send

    class _RequestIdAndSecurityHeadersMiddleware:
        """Pure ASGI middleware that stamps request IDs without buffering SSE streams."""

        def __init__(self, app_inner: ASGIApp) -> None:
            self.app_inner = app_inner

        async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
            if scope.get("type") != "http":
                await self.app_inner(scope, receive, send)
                return

            req_headers = Headers(scope=scope)
            req_id = req_headers.get("x-request-id") or str(uuid.uuid4())
            scope.setdefault("state", {})["request_id"] = req_id

            async def send_with_headers(message: Message) -> None:
                if message.get("type") == "http.response.start":
                    headers = MutableHeaders(scope=message)
                    headers["X-Request-ID"] = req_id
                    headers["X-Content-Type-Options"] = "nosniff"
                await send(message)

            await self.app_inner(scope, receive, send_with_headers)

    app.add_middleware(_RequestIdAndSecurityHeadersMiddleware)

    register_exception_handlers(app)
    app.include_router(health_router, prefix="/api/v1")
    app.include_router(auth_router, prefix="/api/v1")
    app.include_router(profile_router, prefix="/api/v1")
    app.include_router(datasets_router, prefix="/api/v1")
    app.include_router(storage_router, prefix="/api/v1")
    app.include_router(jobs_router, prefix="/api/v1")
    app.include_router(replay_router, prefix="/api/v1")
    app.include_router(ml_router, prefix="/api/v1")
    app.include_router(inference_router, prefix="/api/v1")
    app.include_router(transactions_router, prefix="/api/v1")
    app.include_router(accounts_router, prefix="/api/v1")
    app.include_router(graph_router, prefix="/api/v1")
    app.include_router(alerts_router, prefix="/api/v1")
    app.include_router(analytics_router, prefix="/api/v1")
    app.include_router(cases_router, prefix="/api/v1")
    app.include_router(ai_router, prefix="/api/v1")
    return app


app = create_app()
