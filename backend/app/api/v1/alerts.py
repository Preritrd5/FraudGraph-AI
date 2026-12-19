"""Suspicious Activity Alerts & Human Verification Triage API endpoints (Phase 8 Complete)."""

from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.db.postgres import db_manager
from app.schemas.phase8 import Phase8AlertReviewRequest
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import write_rate_limiter
from app.services.analytics_service import invalidate_analytics_cache, resolve_target_dataset_id
from app.services.audit import record_audit_event

router = APIRouter(prefix="/alerts", tags=["Suspicious Activity Alerts"])

VERDICT_DEFAULT_ALERT_STATUS: dict[str, str] = {
    "confirmed_suspicious": "escalated",
    "suspicious_further_investigation": "escalated",
    "false_positive": "dismissed",
    "no_suspicious_evidence": "dismissed",
    "uncertain": "under_review",
    "inconclusive": "under_review",
    "pending_review": "acknowledged",
    "under_review": "under_review",
    "review_completed": "acknowledged",
}


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


@router.get("")
async def list_alerts(
    dataset_id: UUID | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    severity: str | None = None,
    alert_status: str | None = Query(default=None, alias="status"),
    uncertain_only: bool = False,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id)
    if dataset_id is not None and target_ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    if target_ds is None:
        return {"items": [], "total": 0, "page": page, "page_size": page_size, "has_next": False}

    offset = (page - 1) * page_size
    async with pool.acquire() as conn:
        total = await conn.fetchval(
            """
            SELECT count(*)
            FROM public.alerts al
            WHERE al.dataset_id = $1
              AND ($2::text IS NULL OR al.severity = $2)
              AND ($3::text IS NULL OR al.status = $3)
              AND ($4::boolean = false OR al.is_uncertain_boundary = true)
            """,
            target_ds,
            severity,
            alert_status,
            uncertain_only,
        )
        rows = await conn.fetch(
            """
            SELECT al.id, al.dataset_id, al.transaction_id, al.account_id, al.prediction_id,
                   al.severity, al.status, al.trigger_reason, al.raw_anomaly_score,
                   al.composite_risk_score::float8, al.is_uncertain_boundary,
                   al.assigned_to, al.created_at, al.updated_at,
                   ac.canonical_account_id, ac.entity_name,
                   t.tx_timestamp, t.amount_paid_usd::float8, t.payment_format
            FROM public.alerts al
            JOIN public.accounts ac ON ac.id = al.account_id
            LEFT JOIN public.transactions t ON t.id = al.transaction_id
            WHERE al.dataset_id = $1
              AND ($2::text IS NULL OR al.severity = $2)
              AND ($3::text IS NULL OR al.status = $3)
              AND ($4::boolean = false OR al.is_uncertain_boundary = true)
            ORDER BY al.composite_risk_score DESC, al.created_at DESC
            LIMIT $5 OFFSET $6
            """,
            target_ds,
            severity,
            alert_status,
            uncertain_only,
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


@router.get("/{alert_id}")
async def get_alert_detail(
    alert_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT al.*, al.composite_risk_score::float8 AS composite_risk_score_f,
                   ac.canonical_account_id, ac.entity_name, ac.account_risk_score::float8 AS account_risk_score,
                   t.tx_timestamp, t.tx_external_id, t.amount_paid::float8, t.payment_currency,
                   t.amount_paid_usd::float8, t.payment_format, t.from_account_id, t.to_account_id,
                   p.model_id AS pred_model_id, p.statistical_deviations, p.perturbation_sensitivity, p.shap_explanation,
                   m.version_tag AS model_version, e.algorithm AS model_algorithm, e.feature_tier AS model_feature_tier
            FROM public.alerts al
            JOIN public.datasets d ON d.id = al.dataset_id
            JOIN public.accounts ac ON ac.id = al.account_id
            LEFT JOIN public.transactions t ON t.id = al.transaction_id
            LEFT JOIN public.predictions p ON p.id = al.prediction_id
            LEFT JOIN public.ml_models m ON m.id = p.model_id
            LEFT JOIN public.ml_experiments e ON e.id = m.experiment_id
            WHERE al.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            """,
            alert_id,
            current_user.user_id,
        )
        if row is None:
            raise HTTPException(status_code=404, detail="Alert not found.")
        reviews = await conn.fetch(
            """
            SELECT hr.id, hr.reviewer_id, hr.verdict, hr.review_status,
                   hr.previous_alert_status, hr.next_alert_status,
                   hr.rationale, hr.evidence_references, hr.linked_case_id, hr.created_at,
                   up.email AS reviewer_email
            FROM public.human_reviews hr
            LEFT JOIN public.user_profiles up ON up.id = hr.reviewer_id
            WHERE hr.alert_id = $1 AND hr.reviewer_id = $2
            ORDER BY hr.created_at DESC
            """,
            alert_id,
            current_user.user_id,
        )
        linked_cases = await conn.fetch(
            """
            SELECT c.id, c.case_number, c.title, c.status, c.priority
            FROM public.investigation_cases c
            WHERE c.owner_id = $2
              AND (
                c.source_alert_id = $1
                OR EXISTS (SELECT 1 FROM public.case_linked_alerts cla WHERE cla.case_id = c.id AND cla.alert_id = $1)
              )
            ORDER BY c.updated_at DESC
            """,
            alert_id,
            current_user.user_id,
        )

    data = dict(row)
    data["composite_risk_score"] = float(data.pop("composite_risk_score_f"))
    for jf in ("statistical_deviations", "perturbation_sensitivity", "shap_explanation"):
        if isinstance(data.get(jf), str):
            data[jf] = json.loads(data[jf])
    formatted_reviews = []
    for r in reviews:
        d = dict(r)
        if isinstance(d.get("evidence_references"), str):
            d["evidence_references"] = json.loads(d["evidence_references"])
        formatted_reviews.append(d)
    data["reviews"] = formatted_reviews
    data["linked_cases"] = [dict(c) for c in linked_cases]
    return data


@router.get("/{alert_id}/reviews")
async def get_alert_reviews(
    alert_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        exists = await conn.fetchval(
            """
            SELECT al.id
            FROM public.alerts al
            JOIN public.datasets d ON d.id = al.dataset_id
            WHERE al.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            """,
            alert_id,
            current_user.user_id,
        )
        if exists is None:
            raise HTTPException(status_code=404, detail="Alert not found.")
        reviews = await conn.fetch(
            """
            SELECT hr.*, up.email AS reviewer_email
            FROM public.human_reviews hr
            LEFT JOIN public.user_profiles up ON up.id = hr.reviewer_id
            WHERE hr.alert_id = $1 AND hr.reviewer_id = $2
            ORDER BY hr.created_at DESC
            """,
            alert_id,
            current_user.user_id,
        )
    out = []
    for r in reviews:
        d = dict(r)
        if isinstance(d.get("evidence_references"), str):
            d["evidence_references"] = json.loads(d["evidence_references"])
        out.append(d)
    return {"alert_id": str(alert_id), "reviews": out}


@router.post("/{alert_id}/review", dependencies=[Depends(write_rate_limiter)])
async def submit_alert_review(
    alert_id: UUID,
    payload: Phase8AlertReviewRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Persist structured human review verdict without altering ML prediction scores or dataset labels."""
    pool = _require_pool()
    next_status = payload.status_override or VERDICT_DEFAULT_ALERT_STATUS[payload.verdict]

    async with pool.acquire() as conn:
        alert_row = await conn.fetchrow(
            """
            SELECT al.id, al.transaction_id, al.status AS current_status
            FROM public.alerts al
            JOIN public.datasets d ON d.id = al.dataset_id
            WHERE al.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
            """,
            alert_id,
            current_user.user_id,
        )
        if alert_row is None or alert_row["transaction_id"] is None:
            raise HTTPException(status_code=404, detail="Alert or linked transaction not found.")

        if payload.linked_case_id is not None:
            case_ok = await conn.fetchval(
                "SELECT 1 FROM public.investigation_cases WHERE id = $1 AND owner_id = $2",
                payload.linked_case_id,
                current_user.user_id,
            )
            if not case_ok:
                raise HTTPException(status_code=403, detail="Target investigation case not owned by user.")

        prev_status = str(alert_row["current_status"])
        async with conn.transaction():
            review_id = await conn.fetchval(
                """
                INSERT INTO public.human_reviews (
                  transaction_id, alert_id, reviewer_id, verdict, review_status,
                  previous_alert_status, next_alert_status, rationale,
                  evidence_references, linked_case_id
                )
                VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8::jsonb, $9)
                RETURNING id
                """,
                alert_row["transaction_id"],
                alert_id,
                current_user.user_id,
                payload.verdict,
                prev_status,
                next_status,
                payload.rationale,
                json.dumps(payload.evidence_references),
                payload.linked_case_id,
            )
            await conn.execute(
                "UPDATE public.alerts SET status = $2, assigned_to = $3 WHERE id = $1",
                alert_id,
                next_status,
                current_user.user_id,
            )
            if payload.linked_case_id is not None:
                await conn.execute(
                    """
                    INSERT INTO public.case_linked_alerts (case_id, alert_id, linked_by)
                    VALUES ($1, $2, $3)
                    ON CONFLICT (case_id, alert_id) DO NOTHING
                    """,
                    payload.linked_case_id,
                    alert_id,
                    current_user.user_id,
                )
                await conn.execute(
                    """
                    INSERT INTO public.case_history_events (case_id, actor_id, event_type, summary, details)
                    VALUES ($1, $2, 'human_review_recorded', $3, $4::jsonb)
                    """,
                    payload.linked_case_id,
                    current_user.user_id,
                    f"Human review recorded on alert {str(alert_id)[:8]}: {payload.verdict} ({prev_status} -> {next_status})",
                    json.dumps(
                        {
                            "alert_id": str(alert_id),
                            "review_id": str(review_id),
                            "verdict": payload.verdict,
                            "previous_status": prev_status,
                            "next_status": next_status,
                        }
                    ),
                )

    invalidate_analytics_cache()

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="alert",
        entity_id=str(alert_id),
        action="alert_reviewed",
        metadata={
            "verdict": payload.verdict,
            "previous_status": prev_status,
            "next_status": next_status,
            "review_id": str(review_id),
            "linked_case_id": str(payload.linked_case_id) if payload.linked_case_id else None,
        },
    )
    return {
        "review_id": str(review_id),
        "alert_id": str(alert_id),
        "verdict": payload.verdict,
        "previous_status": prev_status,
        "status": next_status,
        "linked_case_id": str(payload.linked_case_id) if payload.linked_case_id else None,
    }
