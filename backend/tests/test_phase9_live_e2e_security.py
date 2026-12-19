"""Phase 9 Live End-to-End Investigation, XAI Persistence, PDF Storage, and Cross-User Security Tests."""

from __future__ import annotations

import io
from pathlib import Path
import sys
import uuid

from fastapi.testclient import TestClient
import httpx
from pypdf import PdfReader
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
def two_isolated_users():
    settings = get_settings()
    url = settings.NEXT_PUBLIC_SUPABASE_URL.strip()
    pub = settings.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.strip()
    sec = settings.SUPABASE_SECRET_KEY.get_secret_value().strip()
    if not (url and pub and sec):
        pytest.skip("Supabase credentials unavailable.")

    admin = create_client(url, sec, options=_opts())
    tag = uuid.uuid4().hex[:10]
    email_a = f"fg_p9_a_{tag}@example.com"
    email_b = f"fg_p9_b_{tag}@example.com"
    pw_a = f"FG_P9A_{tag}!9"
    pw_b = f"FG_P9B_{tag}!9"

    uids: list[str] = []
    try:
        ua = admin.auth.admin.create_user({"email": email_a, "password": pw_a, "email_confirm": True}).user
        uids.append(str(ua.id))
        ub = admin.auth.admin.create_user({"email": email_b, "password": pw_b, "email_confirm": True}).user
        uids.append(str(ub.id))

        tok_a = create_client(url, pub, options=_opts()).auth.sign_in_with_password({"email": email_a, "password": pw_a}).session.access_token
        tok_b = create_client(url, pub, options=_opts()).auth.sign_in_with_password({"email": email_b, "password": pw_b}).session.access_token
        yield {"token_a": tok_a, "token_b": tok_b}
    finally:
        for uid in uids:
            try:
                admin.auth.admin.delete_user(uid)
            except Exception:
                pass


def test_phase9_full_investigation_lifecycle_pdf_and_cross_user_isolation(two_isolated_users) -> None:
    headers_a = {"Authorization": f"Bearer {two_isolated_users['token_a']}"}
    headers_b = {"Authorization": f"Bearer {two_isolated_users['token_b']}"}

    # Tiny valid 1x1 PNG bytes for private Storage upload check
    png_1x1 = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\x0bIDATx\x9cc`\x00\x00"
        b"\x00\x02\x00\x01H\xaf\xa4q\x00\x00\x00\x00IEND\xaeB`\x82"
    )

    with TestClient(create_app()) as client:
        # 1. Pick real alert + linked transaction
        al_res = client.get("/api/v1/alerts?page_size=5", headers=headers_a)
        assert al_res.status_code == 200 and len(al_res.json()["items"]) > 0
        al = al_res.json()["items"][0]
        alert_id = al["id"]
        tx_id = al["transaction_id"]
        acct_id = al["account_id"]
        orig_score = al["raw_anomaly_score"]

        # 2. Generate & retrieve versioned 3-layer XAI explanation (verify cache reuse on 2nd call)
        ex1 = client.get(f"/api/v1/predictions/{tx_id}/explain", headers=headers_a)
        assert ex1.status_code == 200
        ex1_j = ex1.json()
        assert ex1_j["prediction_snapshot"]["calibrated_probability"] is None
        assert ex1_j["statistical_evidence"]["method"] == "statistical_z_score"
        assert ex1_j["model_sensitivity_evidence"]["method"] == "local_median_perturbation"
        assert "graph_scope" in ex1_j["graph_evidence"]
        ex2 = client.get(f"/api/v1/predictions/{tx_id}/explain", headers=headers_a)
        assert ex2.status_code == 200 and ex2.json()["cached"] is True

        # 3. Create Investigation Case as User A
        cr = client.post(
            "/api/v1/cases",
            headers=headers_a,
            json={
                "title": "Phase 9 Live QA Investigation Dossier",
                "objective": "Verify end-to-end investigation persistence, PDF output & RLS.",
                "priority": "High",
                "primary_account_id": acct_id,
                "source_alert_id": alert_id,
                "linked_transaction_ids": [tx_id],
            },
        )
        assert cr.status_code == 201
        case_data = cr.json()
        case_id = case_data["id"]

        # 4. Submit human review linked to case & confirm original ML score unchanged
        rev = client.post(
            f"/api/v1/alerts/{alert_id}/review",
            headers=headers_a,
            json={
                "verdict": "suspicious_further_investigation",
                "rationale": "Phase 9 verification review linked cleanly.",
                "linked_case_id": case_id,
            },
        )
        assert rev.status_code == 200
        al_after = client.get(f"/api/v1/alerts/{alert_id}", headers=headers_a).json()
        assert al_after["raw_anomaly_score"] == orig_score

        # 5. Attach XAI snapshot evidence + duplicate protection (409)
        ev_payload = {
            "evidence_type": "model_explanation",
            "reference_id": ex1_j["explanation_id"],
            "caption": "Attached Phase 9 XAI snapshot.",
            "model_version": ex1_j["prediction_snapshot"].get("model_version"),
            "snapshot_payload": {"risk": ex1_j["prediction_snapshot"]["composite_risk_score"]},
        }
        assert client.post(f"/api/v1/cases/{case_id}/evidence", headers=headers_a, json=ev_payload).status_code == 201
        assert client.post(f"/api/v1/cases/{case_id}/evidence", headers=headers_a, json=ev_payload).status_code == 409

        # 6. Upload private PNG attachment + reject unsafe MIME upload
        up_ok = client.post(
            f"/api/v1/cases/{case_id}/evidence/upload",
            headers=headers_a,
            data={"caption": "Phase 9 Network PNG"},
            files={"file": ("network.png", png_1x1, "image/png")},
        )
        assert up_ok.status_code == 201 and len(up_ok.json()["integrity_sha256"]) == 64

        up_bad = client.post(
            f"/api/v1/cases/{case_id}/evidence/upload",
            headers=headers_a,
            data={"caption": "Unsafe binary"},
            files={"file": ("bad.exe", b"MZ", "application/x-msdownload")},
        )
        assert up_bad.status_code == 400

        # 7. Notes creation + edit preserving revision + invalid transition rejected
        n_res = client.post(f"/api/v1/cases/{case_id}/notes", headers=headers_a, json={"content_markdown": "Initial draft finding."})
        assert n_res.status_code == 201
        note_id = n_res.json()["id"]
        assert client.patch(f"/api/v1/cases/{case_id}/notes/{note_id}", headers=headers_a, json={"content_markdown": "Revised Phase 9 finding."}).status_code == 200

        assert client.post(f"/api/v1/cases/{case_id}/status", headers=headers_a, json={"next_status": "closed_confirmed"}).status_code == 200
        assert client.post(f"/api/v1/cases/{case_id}/status", headers=headers_a, json={"next_status": "resolved"}).status_code == 400  # invalid from closed_confirmed
        assert client.post(f"/api/v1/cases/{case_id}/status", headers=headers_a, json={"next_status": "under_investigation"}).status_code == 200  # valid reopen

        # 8. Generate genuine PDF report in private Supabase Storage & verify signed download bytes
        rep_res = client.post(f"/api/v1/cases/{case_id}/reports", headers=headers_a, json={"format": "pdf", "include_shap_summary": True})
        assert rep_res.status_code == 201
        rep_j = rep_res.json()
        assert rep_j["report_version"] == 1 and len(rep_j["file_sha256"]) == 64

        dl_meta = client.get(f"/api/v1/cases/{case_id}/reports/{rep_j['id']}/download", headers=headers_a)
        assert dl_meta.status_code == 200
        signed_url = dl_meta.json()["signed_url"]
        dl_bytes = httpx.get(signed_url, timeout=20.0).content
        assert dl_bytes.startswith(b"%PDF")
        pdf_text = "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(dl_bytes)).pages)
        assert case_data["case_number"] in pdf_text
        assert "Revised Phase 9 finding." in pdf_text

        # 9. Strict Cross-User Isolation checks (User B MUST receive 404 on every endpoint!)
        assert client.get(f"/api/v1/cases/{case_id}", headers=headers_b).status_code == 404
        assert client.patch(f"/api/v1/cases/{case_id}", headers=headers_b, json={"title": "Hijack"}).status_code == 404
        assert client.post(f"/api/v1/cases/{case_id}/notes", headers=headers_b, json={"content_markdown": "Intrude"}).status_code == 404
        assert client.post(f"/api/v1/cases/{case_id}/reports", headers=headers_b, json={"format": "pdf"}).status_code == 404
        assert client.get(f"/api/v1/cases/{case_id}/reports/{rep_j['id']}/download", headers=headers_b).status_code == 404

        # Unauthenticated denial check
        assert client.get(f"/api/v1/cases/{case_id}").status_code == 401
        assert client.get(f"/api/v1/predictions/{tx_id}/explain").status_code == 401

        # 10. Clean up temporary test storage objects
        ev_list = client.get(f"/api/v1/cases/{case_id}", headers=headers_a).json()["evidence"]
        for ev in ev_list:
            client.delete(f"/api/v1/cases/{case_id}/evidence/{ev['id']}", headers=headers_a)
