"""Complete Investigation Cases, Evidence Locker, Notes Revisions, Audit Timeline, and PDF Report APIs."""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import re
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status

from app.db.postgres import db_manager
from app.schemas.phase8 import (
    CaseEvidenceCreateRequest,
    CaseLinkRequest,
    CaseNoteCreateRequest,
    CaseNoteUpdateRequest,
    CaseStatusTransitionRequest,
    InvestigationCaseCreateRequest,
    InvestigationCaseUpdateRequest,
    InvestigationReportCreateRequest,
)
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import storage_rate_limiter, write_rate_limiter
from app.services.audit import record_audit_event
from app.services.explanation_service import get_or_generate_prediction_explanation
from app.services.report_pdf import render_investigation_pdf_bytes
from app.services.supabase_client import get_service_supabase_client

router = APIRouter(prefix="/cases", tags=["Investigation Cases & Reports"])

ALLOWED_CASE_TRANSITIONS: dict[str, set[str]] = {
    "open": {"under_investigation", "in_review", "pending_review", "escalated", "resolved", "closed", "closed_confirmed", "closed_false_positive", "archived"},
    "under_investigation": {"open", "in_review", "pending_review", "escalated", "resolved", "closed", "closed_confirmed", "closed_false_positive", "archived"},
    "in_review": {"under_investigation", "pending_review", "escalated", "resolved", "closed", "closed_confirmed", "closed_false_positive", "archived"},
    "pending_review": {"under_investigation", "in_review", "escalated", "resolved", "closed", "closed_confirmed", "closed_false_positive", "archived"},
    "escalated": {"under_investigation", "in_review", "pending_review", "resolved", "closed", "closed_confirmed", "closed_false_positive", "archived"},
    "resolved": {"under_investigation", "in_review", "closed", "closed_confirmed", "closed_false_positive", "archived"},
    "closed": {"open", "under_investigation", "archived"},
    "closed_confirmed": {"open", "under_investigation", "archived"},
    "closed_false_positive": {"open", "under_investigation", "archived"},
    "archived": {"open", "under_investigation"},
}

ALLOWED_EVIDENCE_MIMES: dict[str, str] = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "application/pdf": "pdf",
    "application/json": "json",
    "text/plain": "txt",
    "text/csv": "csv",
}
MAX_EVIDENCE_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB matching bucket policy


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


def _sanitize_filename(name: str) -> str:
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", name.strip())
    return (base or "attachment")[:80]


async def _assert_case_owner(conn: Any, case_id: UUID, user_id: UUID) -> dict[str, Any]:
    row = await conn.fetchrow(
        """
        SELECT c.*, a.canonical_account_id AS primary_account_canonical
        FROM public.investigation_cases c
        LEFT JOIN public.accounts a ON a.id = c.primary_account_id
        WHERE c.id = $1 AND c.owner_id = $2
        """,
        case_id,
        user_id,
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Investigation case not found or unauthorized.")
    return dict(row)


async def _append_case_history(
    conn: Any,
    *,
    case_id: UUID,
    actor_id: UUID,
    event_type: str,
    summary: str,
    details: dict[str, Any] | None = None,
) -> None:
    await conn.execute(
        """
        INSERT INTO public.case_history_events (case_id, actor_id, event_type, summary, details)
        VALUES ($1, $2, $3, $4, $5::jsonb)
        """,
        case_id,
        actor_id,
        event_type,
        summary,
        json.dumps(details or {}),
    )


async def _verify_accessible_entity(conn: Any, entity_type: str, entity_id: UUID, user_id: UUID) -> None:
    if entity_type == "account":
        ok = await conn.fetchval(
            """
            SELECT 1 FROM public.accounts ac
            JOIN public.datasets d ON d.id = ac.dataset_id
            WHERE ac.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            """,
            entity_id,
            user_id,
        )
    elif entity_type == "transaction":
        ok = await conn.fetchval(
            """
            SELECT 1 FROM public.transactions t
            JOIN public.datasets d ON d.id = t.dataset_id
            WHERE t.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            """,
            entity_id,
            user_id,
        )
    elif entity_type == "alert":
        ok = await conn.fetchval(
            """
            SELECT 1 FROM public.alerts al
            JOIN public.datasets d ON d.id = al.dataset_id
            WHERE al.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            """,
            entity_id,
            user_id,
        )
    else:
        ok = None
    if not ok:
        raise HTTPException(status_code=404, detail=f"Referenced {entity_type} ({entity_id}) not found or inaccessible.")


@router.get("")
async def list_investigation_cases(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    case_status: str | None = Query(default=None, alias="status"),
    priority: str | None = None,
    search: str | None = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    offset = (page - 1) * page_size
    search_pat = f"%{search.strip()}%" if search and search.strip() else None

    async with pool.acquire() as conn:
        total = await conn.fetchval(
            """
            SELECT count(*)
            FROM public.investigation_cases c
            WHERE c.owner_id = $1
              AND ($2::text IS NULL OR c.status = $2)
              AND ($3::text IS NULL OR c.priority = $3)
              AND ($4::text IS NULL OR c.case_number ILIKE $4 OR c.title ILIKE $4)
            """,
            current_user.user_id,
            case_status,
            priority,
            search_pat,
        )
        rows = await conn.fetch(
            """
            SELECT c.id, c.case_number, c.title, c.description, c.objective, c.priority, c.status,
                   c.primary_account_id, c.source_alert_id, c.created_at, c.updated_at, c.closed_at,
                   a.canonical_account_id AS primary_account_canonical,
                   (SELECT count(*) FROM public.case_evidence ev WHERE ev.case_id = c.id)::int AS evidence_count,
                   (SELECT count(*) FROM public.case_linked_alerts cla WHERE cla.case_id = c.id)::int AS linked_alert_count,
                   (SELECT count(*) FROM public.case_notes cn WHERE cn.case_id = c.id)::int AS notes_count
            FROM public.investigation_cases c
            LEFT JOIN public.accounts a ON a.id = c.primary_account_id
            WHERE c.owner_id = $1
              AND ($2::text IS NULL OR c.status = $2)
              AND ($3::text IS NULL OR c.priority = $3)
              AND ($4::text IS NULL OR c.case_number ILIKE $4 OR c.title ILIKE $4)
            ORDER BY c.updated_at DESC
            LIMIT $5 OFFSET $6
            """,
            current_user.user_id,
            case_status,
            priority,
            search_pat,
            page_size,
            offset,
        )
    items = [dict(r) for r in rows]
    return {
        "items": items,
        "total": int(total),
        "page": page,
        "page_size": page_size,
        "has_next": (offset + len(items)) < int(total),
    }


@router.post("", status_code=status.HTTP_201_CREATED, dependencies=[Depends(write_rate_limiter)])
async def create_investigation_case(
    payload: InvestigationCaseCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        if payload.primary_account_id:
            await _verify_accessible_entity(conn, "account", payload.primary_account_id, current_user.user_id)
        if payload.source_alert_id:
            await _verify_accessible_entity(conn, "alert", payload.source_alert_id, current_user.user_id)
        for aid in payload.linked_account_ids:
            await _verify_accessible_entity(conn, "account", aid, current_user.user_id)
        for tid in payload.linked_transaction_ids:
            await _verify_accessible_entity(conn, "transaction", tid, current_user.user_id)
        for alid in payload.linked_alert_ids:
            await _verify_accessible_entity(conn, "alert", alid, current_user.user_id)

        case_number = f"FG-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid4().hex[:6].upper()}"
        async with conn.transaction():
            case_id = await conn.fetchval(
                """
                INSERT INTO public.investigation_cases (
                  case_number, title, description, objective, priority, status,
                  owner_id, primary_account_id, source_alert_id
                )
                VALUES ($1, $2, $3, $4, $5, 'open', $6, $7, $8)
                RETURNING id
                """,
                case_number,
                payload.title.strip(),
                payload.description,
                payload.objective,
                payload.priority,
                current_user.user_id,
                payload.primary_account_id,
                payload.source_alert_id,
            )

            all_alerts = list({*payload.linked_alert_ids, *([payload.source_alert_id] if payload.source_alert_id else [])})
            all_accounts = list({*payload.linked_account_ids, *([payload.primary_account_id] if payload.primary_account_id else [])})

            for alid in all_alerts:
                await conn.execute(
                    "INSERT INTO public.case_linked_alerts (case_id, alert_id, linked_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                    case_id,
                    alid,
                    current_user.user_id,
                )
            for aid in all_accounts:
                await conn.execute(
                    "INSERT INTO public.case_linked_accounts (case_id, account_id, linked_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                    case_id,
                    aid,
                    current_user.user_id,
                )
            for tid in payload.linked_transaction_ids:
                await conn.execute(
                    "INSERT INTO public.case_linked_transactions (case_id, transaction_id, linked_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                    case_id,
                    tid,
                    current_user.user_id,
                )

            await _append_case_history(
                conn,
                case_id=case_id,
                actor_id=current_user.user_id,
                event_type="case_created",
                summary=f"Investigation case {case_number} opened with priority {payload.priority}.",
                details={"title": payload.title.strip(), "priority": payload.priority},
            )

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="investigation_case",
        entity_id=str(case_id),
        action="case_created",
        metadata={"case_number": case_number, "priority": payload.priority},
    )
    return await get_investigation_case(case_id, current_user)


async def _load_case_dossier(conn: Any, case_row: dict[str, Any]) -> dict[str, Any]:
    case_id = case_row["id"]
    evidence = await conn.fetch(
        "SELECT * FROM public.case_evidence WHERE case_id = $1 ORDER BY created_at DESC",
        case_id,
    )
    notes = await conn.fetch(
        """
        SELECT cn.*, up.email AS author_email,
               COALESCE((
                 SELECT json_agg(json_build_object(
                   'id', r.id, 'previous_content', r.previous_content,
                   'revision_number', r.revision_number, 'edited_at', r.edited_at
                 ) ORDER BY r.revision_number DESC)
                 FROM public.case_note_revisions r WHERE r.note_id = cn.id
               ), '[]'::json) AS revisions
        FROM public.case_notes cn
        LEFT JOIN public.user_profiles up ON up.id = cn.author_id
        WHERE cn.case_id = $1
        ORDER BY cn.created_at DESC
        """,
        case_id,
    )
    linked_alerts = await conn.fetch(
        """
        SELECT al.id, al.severity, al.status, al.composite_risk_score::float8,
               al.raw_anomaly_score, al.trigger_reason, al.transaction_id, al.account_id,
               ac.canonical_account_id
        FROM public.case_linked_alerts cla
        JOIN public.alerts al ON al.id = cla.alert_id
        JOIN public.accounts ac ON ac.id = al.account_id
        WHERE cla.case_id = $1
        ORDER BY al.composite_risk_score DESC
        """,
        case_id,
    )
    linked_accounts = await conn.fetch(
        """
        SELECT ac.id, ac.canonical_account_id, ac.bank_code, ac.account_risk_score::float8,
               ac.risk_tier,
               (SELECT count(*) FROM public.alerts al WHERE al.account_id = ac.id)::int AS flagged_tx_count,
               (ac.total_in_usd + ac.total_out_usd)::float8 AS total_amount_usd,
               cla.role
        FROM public.case_linked_accounts cla
        JOIN public.accounts ac ON ac.id = cla.account_id
        WHERE cla.case_id = $1
        ORDER BY ac.account_risk_score DESC
        """,
        case_id,
    )
    linked_txs = await conn.fetch(
        """
        SELECT t.id, t.tx_external_id, t.tx_timestamp, t.amount_paid::float8, t.payment_currency,
               t.amount_paid_usd::float8, t.payment_format,
               fa.canonical_account_id AS canonical_from,
               ta.canonical_account_id AS canonical_to,
               p.raw_anomaly_score, p.composite_risk_score::float8, m.version_tag AS model_version
        FROM public.case_linked_transactions clt
        JOIN public.transactions t ON t.id = clt.transaction_id
        JOIN public.accounts fa ON fa.id = t.from_account_id
        JOIN public.accounts ta ON ta.id = t.to_account_id
        LEFT JOIN public.predictions p ON p.transaction_id = t.id
        LEFT JOIN public.ml_models m ON m.id = p.model_id
        WHERE clt.case_id = $1
        ORDER BY t.tx_timestamp DESC
        """,
        case_id,
    )
    timeline = await conn.fetch(
        """
        SELECT he.*, up.email AS actor_email
        FROM public.case_history_events he
        LEFT JOIN public.user_profiles up ON up.id = he.actor_id
        WHERE he.case_id = $1
        ORDER BY he.created_at DESC, he.id DESC
        """,
        case_id,
    )
    reports = await conn.fetch(
        """
        SELECT ir.*, up.email AS generated_by_email
        FROM public.investigation_reports ir
        LEFT JOIN public.user_profiles up ON up.id = ir.generated_by
        WHERE ir.case_id = $1
        ORDER BY ir.report_version DESC, ir.created_at DESC
        """,
        case_id,
    )
    owner_id = case_row["owner_id"]
    reviews = await conn.fetch(
        """
        SELECT hr.*
        FROM public.human_reviews hr
        WHERE hr.linked_case_id = $1
           OR (
             hr.reviewer_id = $2
             AND hr.alert_id IN (SELECT alert_id FROM public.case_linked_alerts WHERE case_id = $1)
           )
        ORDER BY hr.created_at DESC
        """,
        case_id,
        owner_id,
    )

    def _parse(rows: list[Any], jcols: tuple[str, ...] = ()) -> list[dict[str, Any]]:
        out = []
        for r in rows:
            d = dict(r)
            for jc in jcols:
                if isinstance(d.get(jc), str):
                    d[jc] = json.loads(d[jc])
            out.append(d)
        return out

    data = dict(case_row)
    data["evidence"] = _parse(evidence, ("snapshot_payload", "historical_context"))
    data["notes"] = _parse(notes, ("revisions",))
    data["linked_alerts"] = [dict(r) for r in linked_alerts]
    data["linked_accounts"] = [dict(r) for r in linked_accounts]
    data["linked_transactions"] = [dict(r) for r in linked_txs]
    data["timeline"] = _parse(timeline, ("details",))
    data["reports"] = _parse(reports, ("summary_metrics", "evidence_snapshot_refs"))
    data["reviews"] = _parse(reviews, ("evidence_references",))
    return data


@router.get("/{case_id}")
async def get_investigation_case(
    case_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        case_row = await _assert_case_owner(conn, case_id, current_user.user_id)
        return await _load_case_dossier(conn, case_row)


@router.patch("/{case_id}", dependencies=[Depends(write_rate_limiter)])
async def update_investigation_case(
    case_id: UUID,
    payload: InvestigationCaseUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        case_row = await _assert_case_owner(conn, case_id, current_user.user_id)
        new_title = payload.title.strip() if payload.title is not None else case_row["title"]
        new_desc = payload.description if payload.description is not None else case_row["description"]
        new_obj = payload.objective if payload.objective is not None else case_row.get("objective")
        new_prio = payload.priority or case_row["priority"]
        async with conn.transaction():
            await conn.execute(
                """
                UPDATE public.investigation_cases
                SET title = $2, description = $3, objective = $4, priority = $5
                WHERE id = $1
                """,
                case_id,
                new_title,
                new_desc,
                new_obj,
                new_prio,
            )
            await _append_case_history(
                conn,
                case_id=case_id,
                actor_id=current_user.user_id,
                event_type="case_updated",
                summary=f"Case metadata updated (Priority: {case_row['priority']} -> {new_prio}).",
                details={"title": new_title, "priority": new_prio},
            )
    return await get_investigation_case(case_id, current_user)


@router.post("/{case_id}/status", dependencies=[Depends(write_rate_limiter)])
async def transition_case_status(
    case_id: UUID,
    payload: CaseStatusTransitionRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        case_row = await _assert_case_owner(conn, case_id, current_user.user_id)
        curr = str(case_row["status"])
        nxt = payload.next_status
        if curr == nxt:
            return {"case_id": str(case_id), "status": curr, "unchanged": True}

        allowed = ALLOWED_CASE_TRANSITIONS.get(curr, set())
        if nxt not in allowed:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid case status transition: '{curr}' -> '{nxt}'.",
            )

        is_closing = nxt in ("resolved", "closed", "closed_confirmed", "closed_false_positive")
        is_reopening = curr in ("resolved", "closed", "closed_confirmed", "closed_false_positive", "archived") and nxt in ("open", "under_investigation")

        async with conn.transaction():
            await conn.execute(
                """
                UPDATE public.investigation_cases
                SET status = $2,
                    closed_at = CASE WHEN $3::boolean THEN now() WHEN $4::boolean THEN NULL ELSE closed_at END,
                    closed_by = CASE WHEN $3::boolean THEN $5 WHEN $4::boolean THEN NULL ELSE closed_by END,
                    closure_reason = CASE WHEN $3::boolean THEN $6 ELSE closure_reason END,
                    archived_at = CASE WHEN $2 = 'archived' THEN now() WHEN $4::boolean THEN NULL ELSE archived_at END
                WHERE id = $1
                """,
                case_id,
                nxt,
                is_closing,
                is_reopening,
                current_user.user_id,
                payload.reason,
            )
            ev_type = "case_reopened" if is_reopening else ("case_closed" if is_closing else ("case_archived" if nxt == "archived" else "status_changed"))
            await _append_case_history(
                conn,
                case_id=case_id,
                actor_id=current_user.user_id,
                event_type=ev_type,
                summary=f"Case transitioned from '{curr}' to '{nxt}'" + (f" ({payload.reason})" if payload.reason else ""),
                details={"previous_status": curr, "next_status": nxt, "reason": payload.reason},
            )

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="investigation_case",
        entity_id=str(case_id),
        action="case_status_changed",
        metadata={"previous_status": curr, "next_status": nxt},
    )
    return {"case_id": str(case_id), "previous_status": curr, "status": nxt}


@router.post("/{case_id}/links", dependencies=[Depends(write_rate_limiter)])
async def link_entity_to_case(
    case_id: UUID,
    payload: CaseLinkRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        await _assert_case_owner(conn, case_id, current_user.user_id)
        await _verify_accessible_entity(conn, payload.entity_type, payload.entity_id, current_user.user_id)
        async with conn.transaction():
            if payload.entity_type == "alert":
                await conn.execute(
                    "INSERT INTO public.case_linked_alerts (case_id, alert_id, linked_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                    case_id,
                    payload.entity_id,
                    current_user.user_id,
                )
            elif payload.entity_type == "account":
                await conn.execute(
                    "INSERT INTO public.case_linked_accounts (case_id, account_id, role, linked_by) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
                    case_id,
                    payload.entity_id,
                    payload.role,
                    current_user.user_id,
                )
            else:
                await conn.execute(
                    "INSERT INTO public.case_linked_transactions (case_id, transaction_id, linked_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                    case_id,
                    payload.entity_id,
                    current_user.user_id,
                )
            await _append_case_history(
                conn,
                case_id=case_id,
                actor_id=current_user.user_id,
                event_type=f"{payload.entity_type}_linked",
                summary=f"Linked {payload.entity_type} ({str(payload.entity_id)[:8]}) to case.",
                details={"entity_type": payload.entity_type, "entity_id": str(payload.entity_id)},
            )
    return {"linked": True, "case_id": str(case_id), "entity_type": payload.entity_type, "entity_id": str(payload.entity_id)}


@router.post("/{case_id}/evidence", status_code=status.HTTP_201_CREATED, dependencies=[Depends(write_rate_limiter)])
async def add_case_evidence(
    case_id: UUID,
    payload: CaseEvidenceCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        await _assert_case_owner(conn, case_id, current_user.user_id)
        if payload.evidence_type in ("account", "transaction", "alert") and payload.reference_id:
            try:
                await _verify_accessible_entity(conn, payload.evidence_type, UUID(payload.reference_id), current_user.user_id)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail="reference_id must be a valid UUID.") from exc

        if payload.storage_path and not payload.storage_path.startswith(f"{current_user.user_id}/"):
            raise HTTPException(status_code=403, detail="Unauthorized storage object reference.")

        if payload.reference_id:
            dup = await conn.fetchval(
                "SELECT id FROM public.case_evidence WHERE case_id = $1 AND evidence_type = $2 AND reference_id = $3",
                case_id,
                payload.evidence_type,
                payload.reference_id,
            )
            if dup is not None:
                raise HTTPException(status_code=409, detail="Identical evidence item is already attached to this case.")

        payload_digest = hashlib.sha256(
            json.dumps(
                {
                    "type": payload.evidence_type,
                    "ref": payload.reference_id,
                    "snapshot": payload.snapshot_payload,
                    "context": payload.historical_context,
                },
                sort_keys=True,
                default=str,
            ).encode("utf-8")
        ).hexdigest()

        async with conn.transaction():
            ev_id = await conn.fetchval(
                """
                INSERT INTO public.case_evidence (
                  case_id, added_by, evidence_type, reference_id, caption,
                  dataset_version, model_version, historical_context,
                  snapshot_payload, storage_path, integrity_sha256
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11)
                RETURNING id
                """,
                case_id,
                current_user.user_id,
                payload.evidence_type,
                payload.reference_id,
                payload.caption.strip(),
                payload.dataset_version,
                payload.model_version,
                json.dumps(payload.historical_context),
                json.dumps(payload.snapshot_payload) if payload.snapshot_payload is not None else None,
                payload.storage_path,
                payload_digest,
            )
            await _append_case_history(
                conn,
                case_id=case_id,
                actor_id=current_user.user_id,
                event_type="evidence_added",
                summary=f"Attached {payload.evidence_type} evidence: {payload.caption[:90]}",
                details={"evidence_id": str(ev_id), "evidence_type": payload.evidence_type, "reference_id": payload.reference_id},
            )
    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="case_evidence",
        entity_id=str(ev_id),
        action="evidence_added",
        metadata={"case_id": str(case_id), "evidence_type": payload.evidence_type},
    )
    return {"id": str(ev_id), "case_id": str(case_id), "integrity_sha256": payload_digest}


@router.post("/{case_id}/evidence/upload", status_code=status.HTTP_201_CREATED, dependencies=[Depends(storage_rate_limiter)])
async def upload_case_evidence_file(
    case_id: UUID,
    caption: str = Form(..., min_length=2, max_length=500),
    file: UploadFile = File(...),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    ctype = (file.content_type or "").lower()
    if ctype not in ALLOWED_EVIDENCE_MIMES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file MIME type '{ctype}'. Allowed: PNG, JPEG, PDF, JSON, TXT, CSV.",
        )

    raw = await file.read()
    if not raw or len(raw) > MAX_EVIDENCE_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File must be non-empty and <= 10 MB.")

    sha_hex = hashlib.sha256(raw).hexdigest()
    safe_name = _sanitize_filename(file.filename or f"evidence.{ALLOWED_EVIDENCE_MIMES[ctype]}")
    storage_path = f"{current_user.user_id}/cases/{case_id}/{uuid4().hex[:10]}-{safe_name}"

    async with pool.acquire() as conn:
        await _assert_case_owner(conn, case_id, current_user.user_id)

    sb = get_service_supabase_client()
    try:
        sb.storage.from_("evidence").upload(
            path=storage_path,
            file=raw,
            file_options={"content-type": ctype, "upsert": "false"},
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Storage upload failed ({type(exc).__name__}).") from exc

    try:
        async with pool.acquire() as conn:
            async with conn.transaction():
                ev_id = await conn.fetchval(
                    """
                    INSERT INTO public.case_evidence (
                      case_id, added_by, evidence_type, reference_id, caption,
                      storage_path, integrity_sha256, historical_context
                    )
                    VALUES ($1, $2, 'file', $3, $4, $5, $6, $7::jsonb)
                    RETURNING id
                    """,
                    case_id,
                    current_user.user_id,
                    safe_name,
                    caption.strip(),
                    storage_path,
                    sha_hex,
                    json.dumps({"filename": safe_name, "content_type": ctype, "size_bytes": len(raw)}),
                )
                await _append_case_history(
                    conn,
                    case_id=case_id,
                    actor_id=current_user.user_id,
                    event_type="evidence_file_uploaded",
                    summary=f"Uploaded private evidence file '{safe_name}' ({len(raw)} B).",
                    details={"evidence_id": str(ev_id), "storage_path": storage_path, "sha256": sha_hex},
                )
    except Exception as exc:
        try:
            sb.storage.from_("evidence").remove([storage_path])
        except Exception:
            pass
        raise HTTPException(status_code=500, detail="Database persistence failed after storage upload; cleaned up cleanly.") from exc

    return {"id": str(ev_id), "storage_path": storage_path, "integrity_sha256": sha_hex}


@router.delete("/{case_id}/evidence/{evidence_id}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response, dependencies=[Depends(write_rate_limiter)])
async def remove_case_evidence(
    case_id: UUID,
    evidence_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    pool = _require_pool()
    async with pool.acquire() as conn:
        await _assert_case_owner(conn, case_id, current_user.user_id)
        async with conn.transaction():
            ev_row = await conn.fetchrow(
                "DELETE FROM public.case_evidence WHERE id = $1 AND case_id = $2 RETURNING evidence_type, caption, storage_path",
                evidence_id,
                case_id,
            )
            if ev_row is None:
                raise HTTPException(status_code=404, detail="Evidence item not found.")
            await _append_case_history(
                conn,
                case_id=case_id,
                actor_id=current_user.user_id,
                event_type="evidence_removed",
                summary=f"Removed {ev_row['evidence_type']} evidence: {str(ev_row['caption'])[:80]}",
                details={"evidence_id": str(evidence_id)},
            )
        if ev_row["storage_path"]:
            try:
                get_service_supabase_client().storage.from_("evidence").remove([ev_row["storage_path"]])
            except Exception:
                pass
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{case_id}/notes", status_code=status.HTTP_201_CREATED, dependencies=[Depends(write_rate_limiter)])
async def create_case_note(
    case_id: UUID,
    payload: CaseNoteCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        await _assert_case_owner(conn, case_id, current_user.user_id)
        async with conn.transaction():
            row = await conn.fetchrow(
                """
                INSERT INTO public.case_notes (case_id, author_id, content_markdown)
                VALUES ($1, $2, $3)
                RETURNING id, case_id, author_id, content_markdown, created_at, updated_at
                """,
                case_id,
                current_user.user_id,
                payload.content_markdown.strip(),
            )
            await _append_case_history(
                conn,
                case_id=case_id,
                actor_id=current_user.user_id,
                event_type="note_created",
                summary="Investigator note recorded on dossier.",
                details={"note_id": str(row["id"])},
            )
    return dict(row)


@router.patch("/{case_id}/notes/{note_id}", dependencies=[Depends(write_rate_limiter)])
async def update_case_note(
    case_id: UUID,
    note_id: UUID,
    payload: CaseNoteUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Update note content while preserving complete prior revision inside case_note_revisions."""
    pool = _require_pool()
    async with pool.acquire() as conn:
        await _assert_case_owner(conn, case_id, current_user.user_id)
        async with conn.transaction():
            existing = await conn.fetchrow(
                "SELECT id, content_markdown FROM public.case_notes WHERE id = $1 AND case_id = $2",
                note_id,
                case_id,
            )
            if existing is None:
                raise HTTPException(status_code=404, detail="Investigator note not found.")
            rev_num = await conn.fetchval(
                "SELECT COALESCE(MAX(revision_number), 0) + 1 FROM public.case_note_revisions WHERE note_id = $1",
                note_id,
            )
            await conn.execute(
                """
                INSERT INTO public.case_note_revisions (note_id, case_id, editor_id, previous_content, revision_number)
                VALUES ($1, $2, $3, $4, $5)
                """,
                note_id,
                case_id,
                current_user.user_id,
                existing["content_markdown"],
                int(rev_num),
            )
            updated = await conn.fetchrow(
                """
                UPDATE public.case_notes
                SET content_markdown = $2
                WHERE id = $1
                RETURNING id, case_id, author_id, content_markdown, created_at, updated_at
                """,
                note_id,
                payload.content_markdown.strip(),
            )
            await _append_case_history(
                conn,
                case_id=case_id,
                actor_id=current_user.user_id,
                event_type="note_edited",
                summary=f"Investigator note revised cleanly (revision {int(rev_num)} preserved).",
                details={"note_id": str(note_id), "revision_number": int(rev_num)},
            )
    return dict(updated)


@router.get("/{case_id}/timeline")
async def get_case_timeline(
    case_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        await _assert_case_owner(conn, case_id, current_user.user_id)
        rows = await conn.fetch(
            """
            SELECT he.*, up.email AS actor_email
            FROM public.case_history_events he
            LEFT JOIN public.user_profiles up ON up.id = he.actor_id
            WHERE he.case_id = $1
            ORDER BY he.created_at DESC, he.id DESC
            """,
            case_id,
        )
    events = []
    for r in rows:
        d = dict(r)
        if isinstance(d.get("details"), str):
            d["details"] = json.loads(d["details"])
        events.append(d)
    return {"case_id": str(case_id), "events": events}


@router.post("/{case_id}/reports", status_code=status.HTTP_201_CREATED, dependencies=[Depends(write_rate_limiter)])
async def generate_investigation_report(
    case_id: UUID,
    payload: InvestigationReportCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Generate authentic server-side PDF/Markdown/JSON report stored privately in Supabase Storage."""
    pool = _require_pool()
    async with pool.acquire() as conn:
        case_row = await _assert_case_owner(conn, case_id, current_user.user_id)
        dossier_raw = await _load_case_dossier(conn, case_row)
        ds_row = await conn.fetchrow(
            "SELECT name, source_type FROM public.datasets WHERE is_shared = true OR uploaded_by = $1 ORDER BY is_active DESC, created_at DESC LIMIT 1",
            current_user.user_id,
        )
        next_ver = await conn.fetchval(
            "SELECT COALESCE(MAX(report_version), 0) + 1 FROM public.investigation_reports WHERE case_id = $1 AND format = $2",
            case_id,
            payload.format,
        )

    # Fetch / attach genuine XAI records for linked transactions
    explanations: list[dict[str, Any]] = []
    for tx in dossier_raw["linked_transactions"][:5]:
        try:
            expl = await get_or_generate_prediction_explanation(
                pool,
                transaction_id=UUID(str(tx["id"])),
                requester_id=current_user.user_id,
                include_shap=False,
            )
            explanations.append(expl)
        except Exception:
            pass

    report_id = uuid4()
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    model_versions = sorted({str(tx.get("model_version")) for tx in dossier_raw["linked_transactions"] if tx.get("model_version")}) or ["active-model"]

    dossier = {
        "report_meta": {
            "report_id": str(report_id),
            "report_version": int(next_ver),
            "generated_at": generated_at,
            "generated_by_email": current_user.email or str(current_user.user_id),
            "format": payload.format,
        },
        "scope": {
            "dataset_name": f"{ds_row['name']} ({ds_row['source_type']})" if ds_row else "Active Dataset",
            "model_versions": ", ".join(model_versions),
        },
        "case": case_row,
        "alerts": dossier_raw["linked_alerts"],
        "accounts": dossier_raw["linked_accounts"],
        "transactions": dossier_raw["linked_transactions"],
        "explanations": explanations,
        "evidence": dossier_raw["evidence"],
        "notes": dossier_raw["notes"],
        "reviews": dossier_raw["reviews"],
        "timeline": dossier_raw["timeline"],
    }

    if payload.format == "pdf":
        raw_bytes, file_sha = render_investigation_pdf_bytes(dossier)
        ext, content_type = "pdf", "application/pdf"
    elif payload.format == "markdown":
        md_lines = [
            f"# FraudGraph AI Investigation Report ({case_row['case_number']} v{int(next_ver)})",
            f"- **Report ID:** `{report_id}` | **Generated:** {generated_at}",
            f"- **Title:** {case_row['title']} | **Status:** {case_row['status']} | **Priority:** {case_row['priority']}",
            f"- **Disclaimer:** Model anomaly indicators are not calibrated probabilities and do not prove criminal conduct.\n",
            "## Linked Transactions",
            *[f"- {tx['tx_timestamp']} | {tx['canonical_from']} -> {tx['canonical_to']} | Risk {tx.get('composite_risk_score')}/100" for tx in dossier["transactions"]],
            "\n## Investigator Notes",
            *[f"- [{n['created_at']}] {n['content_markdown']}" for n in dossier["notes"]],
        ]
        raw_bytes = "\n".join(md_lines).encode("utf-8")
        file_sha = hashlib.sha256(raw_bytes).hexdigest()
        ext, content_type = "md", "text/markdown"
    else:
        raw_bytes = json.dumps(dossier, indent=2, default=str).encode("utf-8")
        file_sha = hashlib.sha256(raw_bytes).hexdigest()
        ext, content_type = "json", "application/json"

    storage_path = f"{current_user.user_id}/cases/{case_id}/report-v{int(next_ver)}-{str(report_id)[:8]}.{ext}"
    sb = get_service_supabase_client()
    try:
        sb.storage.from_("reports").upload(
            path=storage_path,
            file=raw_bytes,
            file_options={"content-type": content_type, "upsert": "false"},
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Storage upload for report failed ({type(exc).__name__}).") from exc

    ev_refs = [{"id": str(ev["id"]), "type": ev["evidence_type"], "sha256": ev.get("integrity_sha256")} for ev in dossier_raw["evidence"]]
    summary_metrics = {
        "linked_alerts": len(dossier["alerts"]),
        "linked_accounts": len(dossier["accounts"]),
        "linked_transactions": len(dossier["transactions"]),
        "evidence_count": len(dossier["evidence"]),
        "notes_count": len(dossier["notes"]),
        "explanations_included": len(explanations),
    }

    try:
        async with pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    """
                    INSERT INTO public.investigation_reports (
                      id, case_id, generated_by, format, storage_path,
                      summary_metrics, report_version, status, file_sha256,
                      file_size_bytes, evidence_snapshot_refs
                    )
                    VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, 'completed', $8, $9, $10::jsonb)
                    """,
                    report_id,
                    case_id,
                    current_user.user_id,
                    payload.format,
                    storage_path,
                    json.dumps(summary_metrics),
                    int(next_ver),
                    file_sha,
                    len(raw_bytes),
                    json.dumps(ev_refs),
                )
                await _append_case_history(
                    conn,
                    case_id=case_id,
                    actor_id=current_user.user_id,
                    event_type="report_generated",
                    summary=f"Generated {payload.format.upper()} investigation report v{int(next_ver)} ({len(raw_bytes):,} bytes).",
                    details={"report_id": str(report_id), "format": payload.format, "version": int(next_ver), "sha256": file_sha},
                )
    except Exception as exc:
        try:
            sb.storage.from_("reports").remove([storage_path])
        except Exception:
            pass
        raise HTTPException(status_code=500, detail="Failed saving report metadata; storage object cleaned up.") from exc

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="investigation_report",
        entity_id=str(report_id),
        action="report_generated",
        metadata={"case_id": str(case_id), "format": payload.format, "version": int(next_ver), "sha256": file_sha},
    )
    return {
        "id": str(report_id),
        "case_id": str(case_id),
        "format": payload.format,
        "report_version": int(next_ver),
        "status": "completed",
        "file_sha256": file_sha,
        "file_size_bytes": len(raw_bytes),
        "storage_path": storage_path,
        "summary_metrics": summary_metrics,
    }


@router.get("/{case_id}/reports")
async def list_case_reports(
    case_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        await _assert_case_owner(conn, case_id, current_user.user_id)
        rows = await conn.fetch(
            """
            SELECT ir.*, up.email AS generated_by_email
            FROM public.investigation_reports ir
            LEFT JOIN public.user_profiles up ON up.id = ir.generated_by
            WHERE ir.case_id = $1
            ORDER BY ir.report_version DESC, ir.created_at DESC
            """,
            case_id,
        )
    return {"case_id": str(case_id), "reports": [dict(r) for r in rows]}


@router.get("/{case_id}/reports/{report_id}/download", dependencies=[Depends(storage_rate_limiter)])
async def get_report_download_url(
    case_id: UUID,
    report_id: UUID,
    expires_in: int = Query(default=300, ge=30, le=3600),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        await _assert_case_owner(conn, case_id, current_user.user_id)
        rep = await conn.fetchrow(
            "SELECT id, format, report_version, storage_path, file_sha256, file_size_bytes FROM public.investigation_reports WHERE id = $1 AND case_id = $2",
            report_id,
            case_id,
        )
        if rep is None:
            raise HTTPException(status_code=404, detail="Investigation report not found.")
        if not str(rep["storage_path"]).startswith(f"{current_user.user_id}/"):
            raise HTTPException(status_code=403, detail="Access denied outside report owner scope.")

    sb = get_service_supabase_client()
    try:
        res = sb.storage.from_("reports").create_signed_url(rep["storage_path"], expires_in)
        signed_url = res.get("signedURL") or res.get("signedUrl") or res.get("signed_url")
        if not signed_url:
            raise RuntimeError("Signed URL missing.")
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed issuing signed report download URL ({type(exc).__name__}).") from exc

    return {
        "report_id": str(rep["id"]),
        "format": rep["format"],
        "report_version": rep["report_version"],
        "file_sha256": rep["file_sha256"],
        "file_size_bytes": rep["file_size_bytes"],
        "signed_url": signed_url,
        "expires_in_seconds": expires_in,
    }
