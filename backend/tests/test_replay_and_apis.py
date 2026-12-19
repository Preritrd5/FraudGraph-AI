"""Live Phase 5 FastAPI, ML comparison, inference, graph & replay lifecycle tests."""

from __future__ import annotations

from pathlib import Path
import sys
import time
import uuid

from fastapi.testclient import TestClient
import httpx
import pytest
from supabase import ClientOptions, create_client

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings
from app.main import create_app


def _make_opts() -> ClientOptions:
    return ClientOptions(
        persist_session=False,
        auto_refresh_token=False,
        httpx_client=httpx.Client(timeout=25.0),
        storage_client_timeout=25,
    )


@pytest.fixture(scope="module")
def auth_users():
    settings = get_settings()
    url = settings.NEXT_PUBLIC_SUPABASE_URL.strip()
    pub_key = settings.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.strip()
    sec_key = settings.SUPABASE_SECRET_KEY.get_secret_value().strip()
    if not (url and pub_key and sec_key):
        pytest.skip("Supabase credentials unavailable.")

    admin = create_client(url, sec_key, options=_make_opts())
    tag = uuid.uuid4().hex[:10]
    pw_a = f"FG_P5_A_{tag}!9"
    pw_b = f"FG_P5_B_{tag}!9"
    email_a = f"fg_p5_a_{tag}@example.com"
    email_b = f"fg_p5_b_{tag}@example.com"

    created = []
    try:
        ua = admin.auth.admin.create_user(
            {"email": email_a, "password": pw_a, "email_confirm": True, "user_metadata": {"display_name": "Phase5 Alpha"}}
        ).user
        created.append(str(ua.id))
        ub = admin.auth.admin.create_user(
            {"email": email_b, "password": pw_b, "email_confirm": True, "user_metadata": {"display_name": "Phase5 Beta"}}
        ).user
        created.append(str(ub.id))

        tok_a = create_client(url, pub_key, options=_make_opts()).auth.sign_in_with_password(
            {"email": email_a, "password": pw_a}
        ).session.access_token
        tok_b = create_client(url, pub_key, options=_make_opts()).auth.sign_in_with_password(
            {"email": email_b, "password": pw_b}
        ).session.access_token

        yield {"token_a": tok_a, "token_b": tok_b}
    finally:
        for uid in created:
            try:
                admin.auth.admin.delete_user(uid)
            except Exception:
                pass


def test_unauthenticated_phase5_routes_denied() -> None:
    with TestClient(create_app()) as client:
        for path in (
            "/api/v1/analytics/summary",
            "/api/v1/ml/experiments",
            "/api/v1/transactions",
            "/api/v1/accounts",
            "/api/v1/graph/explore",
            "/api/v1/alerts",
        ):
            r = client.get(path)
            assert r.status_code == 401


def test_phase5_live_ml_graph_analytics_and_replay(auth_users) -> None:
    headers_a = {"Authorization": f"Bearer {auth_users['token_a']}"}
    headers_b = {"Authorization": f"Bearer {auth_users['token_b']}"}

    with TestClient(create_app()) as client:
        # Health readiness must report loaded ML model & DB connectivity
        hr = client.get("/api/v1/health/ready")
        assert hr.status_code == 200
        hdata = hr.json()
        assert hdata["database_status"] == "connected"
        assert hdata["ml_model_loaded"] is True

        # Analytics endpoints
        summary = client.get("/api/v1/analytics/summary", headers=headers_a)
        assert summary.status_code == 200
        s_json = summary.json()
        assert s_json["monitored_transactions"] > 0
        assert s_json["active_model"] is not None
        dataset_id = s_json["dataset"]["id"]

        trends = client.get("/api/v1/analytics/trends", headers=headers_a)
        assert trends.status_code == 200 and len(trends.json()["items"]) > 0

        dist = client.get("/api/v1/analytics/risk-distribution", headers=headers_a)
        assert dist.status_code == 200 and len(dist.json()["transaction_bins"]) > 0

        # ML comparison & evaluations
        cmp_res = client.get("/api/v1/ml/experiments/compare", headers=headers_a)
        assert cmp_res.status_code == 200
        models = cmp_res.json()["models"]
        assert len(models) >= 5  # EXP-A, EXP-B, EXP-C, IF, LOF
        active_model_id = s_json["active_model"]["id"]
        eval_res = client.get(f"/api/v1/ml/models/{active_model_id}/evaluations", headers=headers_a)
        assert eval_res.status_code == 200
        assert "test" in eval_res.json()["evaluations"]

        # Live single-transaction inference without persisting test clutter
        inf_res = client.post(
            "/api/v1/inference/transaction",
            headers=headers_a,
            json={
                "dataset_id": dataset_id,
                "from_bank_code": "010",
                "from_account_raw": "SIM_PROBE_A",
                "to_bank_code": "099",
                "to_account_raw": "SIM_PROBE_B",
                "amount_paid": 250000.0,
                "payment_currency": "US Dollar",
                "amount_received": 250000.0,
                "receiving_currency": "US Dollar",
                "payment_format": "Wire",
                "persist_simulated": False,
            },
        )
        assert inf_res.status_code == 200
        pred = inf_res.json()["prediction"]
        assert pred["calibrated_probability"] is None
        assert 0.0 <= pred["composite_risk_score"] <= 100.0
        assert len(pred["statistical_deviations"]["top_deviations"]) > 0

        # Transaction list & XAI explanation endpoint
        tx_res = client.get("/api/v1/transactions?flagged_only=true&page_size=5", headers=headers_a)
        assert tx_res.status_code == 200
        tx_items = tx_res.json()["items"]
        assert len(tx_items) > 0
        first_tx_id = tx_items[0]["id"]
        explain_res = client.get(f"/api/v1/predictions/{first_tx_id}/explain", headers=headers_a)
        assert explain_res.status_code == 200
        assert explain_res.json()["statistical_deviations"]["method"] == "statistical_z_score"

        # Account profile & graph exploration + readiness
        first_acct_id = tx_items[0]["from_account_id"]
        acct_res = client.get(f"/api/v1/accounts/{first_acct_id}", headers=headers_a)
        assert acct_res.status_code == 200
        assert "account_risk_score" in acct_res.json()

        graph_res = client.get(
            f"/api/v1/graph/explore?seed_account_id={first_acct_id}&hops=2&max_nodes=80",
            headers=headers_a,
        )
        assert graph_res.status_code == 200
        g_json = graph_res.json()
        assert "meta" in g_json and "nodes" in g_json and "edges" in g_json
        assert len(g_json["nodes"]) <= 80

        hr2 = client.get("/api/v1/health/ready")
        assert hr2.json()["graph_engine_ready"] is True

        # Replay lifecycle + cross-user isolation + safe reset
        tx_all = client.get("/api/v1/transactions?page_size=1", headers=headers_a)
        baseline_tx_total = tx_all.json()["total"]
        rows_slice = client.get("/api/v1/transactions?page_size=20", headers=headers_a).json()["items"]
        min_idx = min(int(r["source_row_index"]) for r in rows_slice)
        max_idx = min_idx + 15

        sess_create = client.post(
            "/api/v1/replay/sessions",
            headers=headers_a,
            json={
                "dataset_id": dataset_id,
                "speed_multiplier": 25.0,
                "start_row_index": min_idx,
                "end_row_index": max_idx,
            },
        )
        assert sess_create.status_code == 201
        sess_id = sess_create.json()["id"]

        # User B must NOT control or view User A's replay session
        assert client.get(f"/api/v1/replay/sessions/{sess_id}", headers=headers_b).status_code == 404
        assert client.post(f"/api/v1/replay/sessions/{sess_id}/start", headers=headers_b).status_code == 404

        started = client.post(f"/api/v1/replay/sessions/{sess_id}/start", headers=headers_a)
        assert started.status_code == 200
        time.sleep(2.0)

        paused = client.post(f"/api/v1/replay/sessions/{sess_id}/pause", headers=headers_a)
        assert paused.status_code == 200
        assert paused.json()["status"] in ("paused", "completed")

        stopped = client.post(f"/api/v1/replay/sessions/{sess_id}/stop", headers=headers_a)
        assert stopped.status_code == 200

        reset = client.post(f"/api/v1/replay/sessions/{sess_id}/reset", headers=headers_a)
        assert reset.status_code == 200
        assert reset.json()["status"] == "idle"
        assert reset.json()["processed_count"] == 0

        # Ensure reset did NOT delete underlying dataset transactions
        tx_after = client.get("/api/v1/transactions?page_size=1", headers=headers_a)
        assert tx_after.json()["total"] == baseline_tx_total
