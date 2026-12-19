"""Backend security isolation, RLS parity, and API contract regression tests."""

from __future__ import annotations

import hashlib
from pathlib import Path
import sys
import uuid

from fastapi.testclient import TestClient
import httpx
import pytest
from supabase import ClientOptions, create_client

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings
from app.main import create_app


def _opts() -> ClientOptions:
    return ClientOptions(
        persist_session=False,
        auto_refresh_token=False,
        httpx_client=httpx.Client(timeout=25.0),
        storage_client_timeout=25,
    )


@pytest.fixture(scope="module")
def isolated_pair():
    settings = get_settings()
    url = settings.NEXT_PUBLIC_SUPABASE_URL.strip()
    pub = settings.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.strip()
    sec = settings.SUPABASE_SECRET_KEY.get_secret_value().strip()
    if not (url and pub and sec):
        pytest.skip("Supabase credentials unavailable.")

    admin = create_client(url, sec, options=_opts())
    tag = uuid.uuid4().hex[:10]
    email_a = f"fg_sec_a_{tag}@example.com"
    email_b = f"fg_sec_b_{tag}@example.com"
    pw_a = f"FG_SecA_{tag}!9"
    pw_b = f"FG_SecB_{tag}!9"

    uids: list[str] = []
    try:
        ua = admin.auth.admin.create_user({"email": email_a, "password": pw_a, "email_confirm": True}).user
        uids.append(str(ua.id))
        ub = admin.auth.admin.create_user({"email": email_b, "password": pw_b, "email_confirm": True}).user
        uids.append(str(ub.id))

        tok_a = create_client(url, pub, options=_opts()).auth.sign_in_with_password({"email": email_a, "password": pw_a}).session.access_token
        tok_b = create_client(url, pub, options=_opts()).auth.sign_in_with_password({"email": email_b, "password": pw_b}).session.access_token
        yield {
            "admin": admin,
            "uid_a": str(ua.id),
            "uid_b": str(ub.id),
            "email_a": email_a,
            "token_a": tok_a,
            "token_b": tok_b,
        }
    finally:
        for uid in uids:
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


def test_cross_tenant_dataset_idor_human_review_isolation_and_graph_contracts(isolated_pair) -> None:
    headers_a = {"Authorization": f"Bearer {isolated_pair['token_a']}"}
    headers_b = {"Authorization": f"Bearer {isolated_pair['token_b']}"}
    uid_a = isolated_pair["uid_a"]

    with TestClient(create_app()) as client:
        # 1. Create a private dataset owned exclusively by User A
        sample = b"Timestamp,From Bank,Account,To Bank,Account,Amount Received,Receiving Currency,Amount Paid,Payment Currency,Payment Format,Is Laundering\n2022/09/01 00:00,010,8000A,020,8000B,10.0,US Dollar,10.0,US Dollar,ACH,0\n"
        prep = client.post(
            "/api/v1/datasets/upload-prepare",
            headers=headers_a,
            json={"filename": "private_iso.csv", "content_type": "text/csv", "file_size_bytes": len(sample)},
        )
        assert prep.status_code == 200
        storage_path = prep.json()["storage_path"]
        up = httpx.put(prep.json()["signed_upload_url"], content=sample, headers={"Content-Type": "text/csv"}, timeout=15.0)
        assert up.status_code in (200, 201)

        ds_res = client.post(
            "/api/v1/datasets",
            headers=headers_a,
            json={
                "name": f"UserA Private {uid_a[:6]}",
                "source_type": "custom_csv",
                "storage_path": storage_path,
                "sha256_hash": hashlib.sha256(sample).hexdigest(),
                "file_size_bytes": len(sample),
                "total_rows": 1,
            },
        )
        assert ds_res.status_code == 201
        private_ds_id = ds_res.json()["id"]

        # 2. User B MUST NOT read, query, queue jobs on, or run inference against User A's private dataset
        for path in (
            f"/api/v1/analytics/summary?dataset_id={private_ds_id}",
            f"/api/v1/analytics/trends?dataset_id={private_ds_id}",
            f"/api/v1/analytics/risk-distribution?dataset_id={private_ds_id}",
            f"/api/v1/analytics/clusters?dataset_id={private_ds_id}",
            f"/api/v1/transactions?dataset_id={private_ds_id}",
            f"/api/v1/accounts?dataset_id={private_ds_id}",
            f"/api/v1/alerts?dataset_id={private_ds_id}",
            f"/api/v1/graph/explore?dataset_id={private_ds_id}",
            f"/api/v1/graph/clusters?dataset_id={private_ds_id}",
            f"/api/v1/ml/experiments/compare?dataset_id={private_ds_id}",
        ):
            r = client.get(path, headers=headers_b)
            assert r.status_code == 404, f"Expected 404 on {path}, got {r.status_code}"

        job_b = client.post(
            "/api/v1/jobs",
            headers=headers_b,
            json={"dataset_id": private_ds_id, "job_type": "dataset_ingestion", "payload": {}},
        )
        assert job_b.status_code == 404

        inf_b = client.post(
            "/api/v1/inference/transaction",
            headers=headers_b,
            json={
                "dataset_id": private_ds_id,
                "from_bank_code": "010",
                "from_account_raw": "8000A",
                "to_bank_code": "020",
                "to_account_raw": "8000B",
                "amount_paid": 250.0,
                "payment_currency": "US Dollar",
                "amount_received": 250.0,
                "receiving_currency": "US Dollar",
                "payment_format": "Wire",
                "persist_simulated": False,
            },
        )
        assert inf_b.status_code == 404

        # Clean up private dataset storage object
        client.request(
            "DELETE",
            "/api/v1/storage/object",
            headers=headers_a,
            json={"bucket": "datasets", "storage_path": storage_path},
        )

        # 3. Alert human_reviews isolation parity: User B must NEVER see User A's private review rationale/email
        alerts_res = client.get("/api/v1/alerts?page_size=1", headers=headers_a)
        assert alerts_res.status_code == 200 and len(alerts_res.json()["items"]) == 1
        shared_alert = alerts_res.json()["items"][0]
        alert_id = shared_alert["id"]
        canonical_acct = shared_alert["canonical_account_id"]

        secret_marker = f"CONFIDENTIAL_USER_A_{uuid.uuid4().hex[:8]}"
        rev_a = client.post(
            f"/api/v1/alerts/{alert_id}/review",
            headers=headers_a,
            json={"verdict": "under_review", "rationale": secret_marker},
        )
        assert rev_a.status_code == 200

        detail_b = client.get(f"/api/v1/alerts/{alert_id}", headers=headers_b)
        assert detail_b.status_code == 200
        reviews_b = client.get(f"/api/v1/alerts/{alert_id}/reviews", headers=headers_b)
        assert reviews_b.status_code == 200

        for rev_item in detail_b.json()["reviews"] + reviews_b.json()["reviews"]:
            assert secret_marker not in str(rev_item.get("rationale") or "")
            assert rev_item.get("reviewer_email") != isolated_pair["email_a"]

        # 4. Canonical string account seed & path tracing contract (/graph/explore & /graph/paths)
        g_canon = client.get(
            f"/api/v1/graph/explore?seed_account_id={canonical_acct}&hops=1",
            headers=headers_a,
        )
        assert g_canon.status_code == 200
        assert isinstance(g_canon.json()["nodes"], list)

        p_canon = client.get(
            f"/api/v1/graph/paths?source_account_id={canonical_acct}&max_depth=2",
            headers=headers_a,
        )
        assert p_canon.status_code == 200
        assert "paths" in p_canon.json()
