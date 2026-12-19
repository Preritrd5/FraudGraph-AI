"""Pydantic response schemas for foundational health and readiness checks."""

from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    phase: str
    environment: str
    database_status: str
    connection_mode: str
    tables_present: int
    ml_model_loaded: bool
    graph_engine_ready: bool
    credentials_configured: dict[str, bool]
    timestamp_utc: str
