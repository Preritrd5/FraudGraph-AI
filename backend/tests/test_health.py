"""Foundational backend tests for health, config validation, and error hygiene."""

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


client = TestClient(create_app())


def test_health_endpoint_reports_genuine_status() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert "Phase" in payload["phase"]
    assert isinstance(payload["ml_model_loaded"], bool)
    assert isinstance(payload["graph_engine_ready"], bool)
    assert isinstance(payload["credentials_configured"], dict)
    for key, val in payload["credentials_configured"].items():
        assert isinstance(val, bool), f"Credential field {key} must be boolean"


def test_health_response_has_security_headers() -> None:
    response = client.get("/api/v1/health")
    assert response.headers.get("X-Content-Type-Options") == "nosniff"
    assert response.headers.get("X-Request-ID")


def test_protected_routes_reject_missing_token() -> None:
    for path in ("/api/v1/auth/me", "/api/v1/profile", "/api/v1/preferences", "/api/v1/datasets", "/api/v1/jobs"):
        res = client.get(path)
        assert res.status_code == 401
        body = res.json()
        assert body["error"]["code"] == "HTTP_401"


def test_protected_route_rejects_forged_jwt() -> None:
    res = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer forged.invalid.jwt"})
    assert res.status_code == 401


def test_validation_error_envelope_is_standardized() -> None:
    response = client.get("/api/v1/health?check_db=not_a_boolean")
    assert response.status_code == 422
    payload = response.json()
    assert payload["error"]["code"] == "VALIDATION_ERROR"
    assert payload["error"]["request_id"]


def test_not_found_uses_standard_error_envelope() -> None:
    response = client.get("/api/v1/nonexistent-route")
    assert response.status_code == 404
    payload = response.json()
    assert payload["error"]["code"] == "HTTP_404"


def test_settings_preserve_secret_wrapping() -> None:
    settings = get_settings()
    dumped = str(settings.model_dump())
    assert "SecretStr('**********')" in dumped or settings.DATABASE_URL.get_secret_value() == ""
