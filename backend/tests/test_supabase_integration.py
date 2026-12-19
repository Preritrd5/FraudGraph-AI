"""Real Supabase integration, Auth, RLS cross-user isolation, Storage & Realtime tests.

Creates two isolated ephemeral test users, executes live verification against the
configured Supabase project, and cleans up all created test records and users.
"""

import asyncio
import hashlib
import time
import uuid

from fastapi.testclient import TestClient
import httpx
import pytest
from supabase import ClientOptions, create_client
from supabase._async.client import create_client as acreate_client

from app.core.config import get_settings
from app.main import create_app


def _make_opts(headers: dict[str, str] | None = None) -> ClientOptions:
    """Create isolated non-shared ClientOptions per client instance."""
    return ClientOptions(
        persist_session=False,
        auto_refresh_token=False,
        headers=headers or {},
        httpx_client=httpx.Client(timeout=25.0),
        storage_client_timeout=25,
    )


@pytest.fixture(scope="module")
def supabase_test_context():
    settings = get_settings()
    url = settings.NEXT_PUBLIC_SUPABASE_URL.strip()
    pub_key = settings.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.strip()
    sec_key = settings.SUPABASE_SECRET_KEY.get_secret_value().strip()
    if not (url and pub_key and sec_key):
        pytest.skip("Supabase credentials not configured.")

    admin = create_client(url, sec_key, options=_make_opts())
    tag = uuid.uuid4().hex[:10]
    pw_a = f"FG_TestA_{tag}!9"
    pw_b = f"FG_TestB_{tag}!9"
    email_a = f"fg_test_a_{tag}@example.com"
    email_b = f"fg_test_b_{tag}@example.com"

    created_ids: list[str] = []
    try:
        user_a = admin.auth.admin.create_user(
            {"email": email_a, "password": pw_a, "email_confirm": True, "user_metadata": {"display_name": "Investigator Alpha"}}
        ).user
        created_ids.append(str(user_a.id))
        user_b = admin.auth.admin.create_user(
            {"email": email_b, "password": pw_b, "email_confirm": True, "user_metadata": {"display_name": "Investigator Beta"}}
        ).user
        created_ids.append(str(user_b.id))

        auth_a = create_client(url, pub_key, options=_make_opts())
        session_a = auth_a.auth.sign_in_with_password({"email": email_a, "password": pw_a}).session
        auth_b = create_client(url, pub_key, options=_make_opts())
        session_b = auth_b.auth.sign_in_with_password({"email": email_b, "password": pw_b}).session
        anon_client = create_client(url, pub_key, options=_make_opts())

        yield {
            "url": url,
            "pub_key": pub_key,
            "admin": admin,
            "anon": anon_client,
            "user_a": user_a,
            "user_b": user_b,
            "token_a": session_a.access_token,
            "token_b": session_b.access_token,
            "client_a": create_client(
                url,
                pub_key,
                options=_make_opts({"Authorization": f"Bearer {session_a.access_token}"}),
            ),
            "client_b": create_client(
                url,
                pub_key,
                options=_make_opts({"Authorization": f"Bearer {session_b.access_token}"}),
            ),
        }
    finally:
        for uid in created_ids:
            try:
                for bucket in ("datasets", "evidence", "reports"):
                    items = admin.storage.from_(bucket).list(uid)
                    if items:
                        admin.storage.from_(bucket).remove([f"{uid}/{it['name']}" for it in items])
            except Exception:
                pass
            try:
                admin.auth.admin.delete_user(uid)
            except Exception:
                pass


def test_live_readiness_and_authenticated_profile_preferences_lifecycle(supabase_test_context) -> None:
    ctx = supabase_test_context
    headers_a = {"Authorization": f"Bearer {ctx['token_a']}"}

    with TestClient(create_app()) as api:
        # 1. Live readiness via Supavisor pooler
        t0 = time.perf_counter()
        ready = api.get("/api/v1/health/ready")
        ready_ms = (time.perf_counter() - t0) * 1000
        assert ready.status_code == 200
        rdata = ready.json()
        assert rdata["database_status"] == "connected"
        assert rdata["tables_present"] >= 25
        assert isinstance(rdata["ml_model_loaded"], bool)
        assert isinstance(rdata["graph_engine_ready"], bool)

        # 2. Verify auth trigger created user_profiles & user_preferences automatically
        t1 = time.perf_counter()
        me = api.get("/api/v1/auth/me", headers=headers_a)
        me_ms = (time.perf_counter() - t1) * 1000
        assert me.status_code == 200
        assert me.json()["display_name"] == "Investigator Alpha"

        # 3. Update profile & preferences via FastAPI and confirm persistence
        t2 = time.perf_counter()
        upd_prof = api.patch("/api/v1/profile", headers=headers_a, json={"display_name": "Alpha Lead"})
        prof_ms = (time.perf_counter() - t2) * 1000
        assert upd_prof.status_code == 200
        assert upd_prof.json()["display_name"] == "Alpha Lead"

        upd_pref = api.patch(
            "/api/v1/preferences",
            headers=headers_a,
            json={"theme": "arctic", "reduced_motion": True, "default_graph_mode": "2d", "graph_node_cap": 450},
        )
        assert upd_pref.status_code == 200
        assert upd_pref.json()["theme"] == "arctic"
        assert upd_pref.json()["graph_node_cap"] == 450

        # 4. Register dataset metadata & queue background job + idle replay session
        sample_bytes = b"Timestamp,From Bank,Account,To Bank,Account,Amount Received,Receiving Currency,Amount Paid,Payment Currency,Payment Format,Is Laundering\n2022/09/01 00:00,010,8000A,020,8000B,100.0,US Dollar,100.0,US Dollar,ACH,0\n"
        digest = hashlib.sha256(sample_bytes).hexdigest()

        prep = api.post(
            "/api/v1/datasets/upload-prepare",
            headers=headers_a,
            json={"filename": "phase4_test.csv", "content_type": "text/csv", "file_size_bytes": len(sample_bytes)},
        )
        assert prep.status_code == 200
        storage_path = prep.json()["storage_path"]
        assert storage_path.startswith(f"{ctx['user_a'].id}/")

        t3 = time.perf_counter()
        up_res = httpx.put(
            prep.json()["signed_upload_url"],
            content=sample_bytes,
            headers={"Content-Type": "text/csv"},
            timeout=15.0,
        )
        upload_ms = (time.perf_counter() - t3) * 1000
        assert up_res.status_code in (200, 201)

        ds = api.post(
            "/api/v1/datasets",
            headers=headers_a,
            json={
                "name": "Phase 4 Integration Test CSV",
                "source_type": "custom_csv",
                "storage_path": storage_path,
                "sha256_hash": digest,
                "file_size_bytes": len(sample_bytes),
                "total_rows": 1,
            },
        )
        assert ds.status_code == 201
        dataset_id = ds.json()["id"]
        assert ds.json()["processing_status"] == "registered"

        # Signed URL authorized download by User A works; User B rejected 403
        surl_a = api.post(
            "/api/v1/storage/signed-url",
            headers=headers_a,
            json={"bucket": "datasets", "storage_path": storage_path, "expires_in_seconds": 60},
        )
        assert surl_a.status_code == 200
        dl_a = httpx.get(surl_a.json()["signed_url"], timeout=10.0)
        assert dl_a.status_code == 200
        assert b"8000A" in dl_a.content

        surl_b = api.post(
            "/api/v1/storage/signed-url",
            headers={"Authorization": f"Bearer {ctx['token_b']}"},
            json={"bucket": "datasets", "storage_path": storage_path, "expires_in_seconds": 60},
        )
        assert surl_b.status_code == 403

        # Queue persistent background job & idle replay session
        job = api.post(
            "/api/v1/jobs",
            headers=headers_a,
            json={"dataset_id": dataset_id, "job_type": "dataset_ingestion", "payload": {"note": "phase4_test"}},
        )
        assert job.status_code == 202
        assert job.json()["status"] == "queued"

        replay = api.post(
            "/api/v1/replay/sessions",
            headers=headers_a,
            json={"dataset_id": dataset_id, "speed_multiplier": 5.0, "start_row_index": 0, "end_row_index": 1},
        )
        assert replay.status_code == 201
        assert replay.json()["status"] == "idle"

        # Controlled storage deletion by User A
        del_res = api.request(
            "DELETE",
            "/api/v1/storage/object",
            headers=headers_a,
            json={"bucket": "datasets", "storage_path": storage_path},
        )
        assert del_res.status_code == 204
        print(
            f"\n[PERF] mode={rdata['connection_mode']} ready_ms={ready_ms:.1f} auth_me_ms={me_ms:.1f} profile_patch_ms={prof_ms:.1f} storage_upload_ms={upload_ms:.1f}"
        )


def test_rls_cross_user_isolation_and_client_write_blocking(supabase_test_context) -> None:
    ctx = supabase_test_context
    ca = ctx["client_a"]
    cb = ctx["client_b"]
    anon = ctx["anon"]
    uid_a = str(ctx["user_a"].id)
    uid_b = str(ctx["user_b"].id)

    # 1. Anonymous role denied on private tables (42501 permission denied)
    for tbl in ("user_profiles", "investigation_cases", "predictions"):
        with pytest.raises(Exception):
            anon.table(tbl).select("*").execute()

    # 2. User A creates a private case via Supabase PostgREST under RLS
    case_res = ca.table("investigation_cases").insert(
        {
            "case_number": f"CASE-P4-{uuid.uuid4().hex[:6]}",
            "title": "User A Confidential Case",
            "priority": "High",
            "owner_id": uid_a,
        }
    ).execute()
    assert len(case_res.data) == 1
    case_id = case_res.data[0]["id"]

    # 3. User B cannot read, update, or delete User A's case, profile, or preferences
    assert cb.table("investigation_cases").select("*").eq("id", case_id).execute().data == []
    assert cb.table("user_profiles").select("*").eq("id", uid_a).execute().data == []
    assert cb.table("user_preferences").select("*").eq("user_id", uid_a).execute().data == []

    assert cb.table("investigation_cases").update({"title": "Tampered"}).eq("id", case_id).execute().data == []
    assert cb.table("investigation_cases").delete().eq("id", case_id).execute().data == []

    # 4. Unauthorized client inserts into system-protected ML / alert / audit tables denied
    for tbl, body in (
        ("audit_logs", {"actor_id": uid_b, "entity_type": "test", "entity_id": "1", "action": "fake"}),
        ("ml_models", {"experiment_id": str(uuid.uuid4()), "version_tag": "fake", "storage_path": "x", "sha256_digest": "a" * 64, "sklearn_version": "1", "feature_schema": {}, "fx_table": {}, "decision_threshold": 0.0}),
        ("predictions", {"transaction_id": str(uuid.uuid4()), "model_id": str(uuid.uuid4()), "raw_anomaly_score": -1.0, "composite_risk_score": 99.0, "is_flagged": True, "inference_latency_ms": 1.0}),
    ):
        with pytest.raises(Exception):
            cb.table(tbl).insert(body).execute()


def test_realtime_postgres_changes_delivery_and_isolation(supabase_test_context) -> None:
    ctx = supabase_test_context

    async def verify_realtime() -> None:
        ca = await acreate_client(ctx["url"], ctx["pub_key"])
        cb = await acreate_client(ctx["url"], ctx["pub_key"])
        await ca.realtime.set_auth(ctx["token_a"])
        await cb.realtime.set_auth(ctx["token_b"])

        events_a: list[dict] = []
        events_b: list[dict] = []

        ch_a = ca.channel("p4-jobs-a")
        ch_a.on_postgres_changes(
            "INSERT",
            schema="public",
            table="background_jobs",
            callback=lambda payload: events_a.append(payload),
        )
        ch_b = cb.channel("p4-jobs-b")
        ch_b.on_postgres_changes(
            "INSERT",
            schema="public",
            table="background_jobs",
            callback=lambda payload: events_b.append(payload),
        )

        await ch_a.subscribe()
        await ch_b.subscribe()
        await asyncio.sleep(1.5)

        t0 = time.perf_counter()
        ctx["client_a"].table("background_jobs").insert(
            {
                "owner_id": str(ctx["user_a"].id),
                "job_type": "dataset_ingestion",
                "status": "queued",
                "progress_pct": 0,
            }
        ).execute()

        for _ in range(20):
            if events_a:
                break
            await asyncio.sleep(0.25)
        rt_ms = (time.perf_counter() - t0) * 1000

        # Wait briefly to confirm User B receives zero private events belonging to User A
        await asyncio.sleep(0.8)
        await ch_a.unsubscribe()
        await ch_b.unsubscribe()
        await ca.realtime.close()
        await cb.realtime.close()

        assert len(events_a) >= 1, "Authorized User A did not receive Realtime INSERT event"
        assert events_a[0]["data"]["record"]["owner_id"] == str(ctx["user_a"].id)
        assert len(events_b) == 0, "User B received private Realtime event belonging to User A!"
        print(f"[PERF] realtime_delivery_ms={rt_ms:.1f}")

    asyncio.run(verify_realtime())
