"""Controlled read-only analytical tools & server-side context verification for Gemini AI Assistant.

Security invariants:
- Strictly read-only, parameterized queries (never accepts or generates arbitrary SQL).
- Resource-level ownership enforced server-side (`owner_id = user_id`, `d.is_shared OR d.uploaded_by = user_id`).
- Bounded payload sizes to prevent dataset exfiltration or prompt overflow.
- Never includes secrets, credentials, passwords, or private emails in model context.
- Every citation emitted in `verified_evidence_references` corresponds to a server-verified DB/graph entity.
"""

from __future__ import annotations

import json
import re
from typing import Any
from uuid import UUID

import asyncpg
from google.genai import types

from app.graph.engine import graph_engine
from app.schemas.ai import AssistantContextInput
from app.services.analytics_service import (
    get_clusters_analytics,
    get_dashboard_summary,
    get_risk_distribution,
    resolve_target_dataset_id,
)
from app.services.explanation_service import get_or_generate_prediction_explanation

PLATFORM_DIRECTORY: list[dict[str, str]] = [
    {"title": "Dashboard", "route": "/dashboard", "group": "Workspace", "summary": "KPIs, dataset scope, transaction trends, risk distribution, high-risk clusters & replay overview."},
    {"title": "Transaction Monitor", "route": "/transactions", "group": "Workspace", "summary": "Paginated financial transaction table with anomaly scores, channel/currency filters & single-tx detail inspection."},
    {"title": "Transaction Replay", "route": "/transactions/replay", "group": "Workspace", "summary": "Historical chronological streaming simulation scoring queued transfers against the active One-Class SVM model."},
    {"title": "AI Assistant", "route": "/ai-assistant", "group": "AI Assistance", "summary": "Full-screen Gemini financial intelligence copilot with persistent conversation history and grounded evidence."},
    {"title": "Graph Intelligence", "route": "/graph", "group": "Fraud Intelligence", "summary": "Interactive 2D Cytoscape.js and 3D Three.js WebGL financial network explorer backed by NetworkX."},
    {"title": "Account Intelligence", "route": "/accounts", "group": "Fraud Intelligence", "summary": "Account behavioral baselines, volume asymmetry, counterparty profiles & ATO shift scoring."},
    {"title": "Fraud Alerts", "route": "/alerts", "group": "Fraud Intelligence", "summary": "Human verification triage queue distinguishing suspicious anomaly indicators from confirmed fraud."},
    {"title": "Explainable AI", "route": "/explainability", "group": "Fraud Intelligence", "summary": "Three-layer scientific evidence breakdown: statistical Z-scores, local model perturbation sensitivity & causal graph context."},
    {"title": "Investigation Cases", "route": "/investigations", "group": "Investigation", "summary": "Owner-isolated case workspace for evidence locking, immutable timeline events & analyst notes."},
    {"title": "Reports", "route": "/reports", "group": "Investigation", "summary": "SHA-256 verifiable PDF, Markdown & JSON investigation report export console."},
    {"title": "Dataset Management", "route": "/datasets", "group": "Machine Learning", "summary": "Dataset provenance distinguishing full IBM AML source scope from chronological operational subset."},
    {"title": "ML Laboratory", "route": "/ml-lab", "group": "Machine Learning", "summary": "One-Class SVM hyperparameter experimentation benchmarked against Isolation Forest and Local Outlier Factor."},
    {"title": "Model Evaluation", "route": "/evaluation", "group": "Machine Learning", "summary": "Held-out chronological test metrics: Precision-Recall curves, Average Precision, FPR & confusion matrices."},
]


def _clean_untrusted_text(value: Any, max_len: int = 280) -> str:
    """Sanitize untrusted DB strings before embedding into model tool context."""
    text = str(value or "").replace("\r", " ").replace("\n", " ")
    text = re.sub(r"<\s*/?\s*retrieved_application_data[^>]*>", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > max_len:
        return text[: max_len - 3] + "..."
    return text


def _parse_json_safe(val: Any) -> Any:
    if isinstance(val, str):
        try:
            return json.loads(val)
        except Exception:
            return val
    return val


def _try_uuid(val: str | None) -> UUID | None:
    if not val:
        return None
    try:
        return UUID(val.strip())
    except Exception:
        return None


def _add_evidence(
    bucket: dict[str, dict[str, Any]],
    *,
    kind: str,
    entity_id: str,
    label: str,
    href: str,
    scope: str | None = None,
) -> None:
    key = f"{kind}:{entity_id}"
    if key not in bucket:
        bucket[key] = {
            "kind": kind,
            "id": entity_id,
            "label": _clean_untrusted_text(label, 90),
            "href": href,
            "scope": scope,
        }


def get_tool_declarations() -> list[types.FunctionDeclaration]:
    """Declare read-only Gemini tool interfaces."""
    return [
        types.FunctionDeclaration(
            name="get_dashboard_summary",
            description="Retrieve live authorized Intelligence Dashboard KPIs, active One-Class SVM model config, dataset scope, risk distribution bins, and top NetworkX clusters.",
            parameters={"type": "object", "properties": {}, "required": []},
        ),
        types.FunctionDeclaration(
            name="search_transactions",
            description="Search or list authorized financial transactions joined with One-Class SVM risk scores. Returns up to 8 bounded records.",
            parameters={
                "type": "object",
                "properties": {
                    "search": {"type": "string", "description": "Optional canonical account prefix/substring filter."},
                    "flagged_only": {"type": "boolean", "description": "If true, return only model-flagged transactions."},
                    "min_risk_score": {"type": "number", "description": "Minimum composite risk score 0-100."},
                    "limit": {"type": "integer", "description": "Number of transactions to retrieve (1-8)."},
                },
                "required": [],
            },
        ),
        types.FunctionDeclaration(
            name="get_transaction_explanation",
            description="Retrieve verified prediction details and three-layer Explainable AI evidence (statistical Z-scores, local perturbation sensitivity, behavioural summary, graph context, and optional SHAP status) for a specific transaction UUID.",
            parameters={
                "type": "object",
                "properties": {
                    "transaction_id": {"type": "string", "description": "The UUID of the transaction to inspect."},
                },
                "required": ["transaction_id"],
            },
        ),
        types.FunctionDeclaration(
            name="get_account_intelligence",
            description="Retrieve authorized account behavioral profile, transaction counts, incoming/outgoing USD totals, ATO shift score, risk tier, recent transfers, and 1-hop NetworkX neighbors by account UUID or canonical ID (e.g. bank:account).",
            parameters={
                "type": "object",
                "properties": {
                    "account_ref": {"type": "string", "description": "Account UUID or canonical account ID (or search term)."},
                },
                "required": ["account_ref"],
            },
        ),
        types.FunctionDeclaration(
            name="get_fraud_alerts",
            description="Retrieve authorized suspicious activity alert queue items, trigger reasons, severity, review status, and human review counts.",
            parameters={
                "type": "object",
                "properties": {
                    "alert_id": {"type": "string", "description": "Optional specific alert UUID."},
                    "severity": {"type": "string", "description": "Optional severity filter: Low, Medium, High, Critical."},
                    "status": {"type": "string", "description": "Optional status filter: new, acknowledged, under_review, escalated, dismissed."},
                    "limit": {"type": "integer", "description": "Max alerts returned (1-8)."},
                },
                "required": [],
            },
        ),
        types.FunctionDeclaration(
            name="get_graph_network_summary",
            description="Retrieve NetworkX financial graph topology summary, cluster community statistics, and optionally a bounded subgraph around a specific account UUID or canonical ID.",
            parameters={
                "type": "object",
                "properties": {
                    "seed_account_ref": {"type": "string", "description": "Optional seed account UUID or canonical ID."},
                    "hops": {"type": "integer", "description": "Subgraph hop radius (1-3)."},
                    "min_risk_score": {"type": "number", "description": "Minimum node risk threshold (0-100)."},
                },
                "required": [],
            },
        ),
        types.FunctionDeclaration(
            name="get_investigation_case_summary",
            description="Retrieve investigation cases strictly owned by the authenticated user, including case status, priority, evidence count, and sanitized note excerpts.",
            parameters={
                "type": "object",
                "properties": {
                    "case_id": {"type": "string", "description": "Optional investigation case UUID owned by the signed-in user."},
                },
                "required": [],
            },
        ),
        types.FunctionDeclaration(
            name="get_investigation_report_summary",
            description="Retrieve generated investigation report metadata (format, version, integrity SHA-256 prefix, summary metrics) strictly scoped to the user's owned cases.",
            parameters={
                "type": "object",
                "properties": {
                    "case_id": {"type": "string", "description": "Optional case UUID filter."},
                    "report_id": {"type": "string", "description": "Optional report UUID filter."},
                },
                "required": [],
            },
        ),
        types.FunctionDeclaration(
            name="get_dataset_governance",
            description="Retrieve dataset provenance, full source rows vs operational analyzed subset counts, chronological cutoffs, and data quality summary.",
            parameters={"type": "object", "properties": {}, "required": []},
        ),
        types.FunctionDeclaration(
            name="get_replay_sessions_status",
            description="Retrieve historical chronological Transaction Replay sessions for the signed-in analyst.",
            parameters={"type": "object", "properties": {}, "required": []},
        ),
        types.FunctionDeclaration(
            name="get_model_evaluation_and_experiments",
            description="Retrieve authentic chronological held-out test metrics (Average Precision, Precision, Recall, F1, FPR, confusion matrix, runtime) across One-Class SVM ablations, Isolation Forest, and Local Outlier Factor.",
            parameters={"type": "object", "properties": {}, "required": []},
        ),
        types.FunctionDeclaration(
            name="get_platform_navigation_routes",
            description="Retrieve verified FraudGraph AI navigation routes and module summaries.",
            parameters={"type": "object", "properties": {}, "required": []},
        ),
    ]


async def execute_ai_tool(
    pool: asyncpg.Pool,
    *,
    user_id: UUID,
    tool_name: str,
    args: dict[str, Any] | None,
    evidence_bucket: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Execute one verified, read-only analytical tool strictly within user authorization."""
    params = args or {}

    if tool_name == "get_platform_navigation_routes":
        return {"routes": PLATFORM_DIRECTORY}

    if tool_name == "get_dashboard_summary":
        summary = await get_dashboard_summary(pool, user_id=user_id)
        dist = await get_risk_distribution(pool, user_id=user_id)
        clusters = await get_clusters_analytics(pool, limit=6, user_id=user_id)
        ds = summary.get("dataset") or {}
        _add_evidence(
            evidence_bucket,
            kind="page",
            entity_id="dashboard",
            label="Intelligence Dashboard",
            href="/dashboard",
            scope=ds.get("name") or "Operational Dataset",
        )
        return {
            "dataset": ds,
            "total_source_transactions": summary.get("total_source_transactions"),
            "monitored_transactions": summary.get("monitored_transactions"),
            "scored_transactions": summary.get("scored_transactions"),
            "suspicious_transactions": summary.get("suspicious_transactions"),
            "uncertain_boundary_transactions": summary.get("uncertain_boundary_transactions"),
            "suspicious_rate_pct": summary.get("suspicious_rate_pct"),
            "total_accounts": summary.get("total_accounts"),
            "high_risk_accounts": summary.get("high_risk_accounts"),
            "open_alerts": summary.get("open_alerts"),
            "critical_alerts": summary.get("critical_alerts"),
            "mean_risk_score": summary.get("mean_risk_score"),
            "p95_risk_score": summary.get("p95_risk_score"),
            "active_model": summary.get("active_model"),
            "latest_replay": summary.get("latest_replay"),
            "risk_distribution": dist,
            "top_clusters": clusters.get("live_clusters", [])[:6],
        }

    if tool_name == "search_transactions":
        target_ds = await resolve_target_dataset_id(pool, user_id=user_id)
        if not target_ds:
            return {"items": [], "note": "No accessible active dataset found."}
        limit = max(1, min(8, int(params.get("limit") or 6)))
        flagged_only = bool(params.get("flagged_only", False))
        min_risk = max(0.0, min(100.0, float(params.get("min_risk_score") or 0.0)))
        search_raw = str(params.get("search") or "").strip()
        search_pat = f"%{search_raw}%" if search_raw else None
        async with pool.acquire() as conn:
            active_model_id = await conn.fetchval("SELECT id FROM public.ml_models WHERE is_active = true LIMIT 1")
            rows = await conn.fetch(
                """
                SELECT t.id, t.tx_external_id, t.tx_timestamp, t.amount_paid::float8, t.payment_currency,
                       t.amount_paid_usd::float8, t.payment_format, t.is_cross_bank, t.is_cross_currency,
                       fa.canonical_account_id AS sender, ta.canonical_account_id AS receiver,
                       p.raw_anomaly_score, p.composite_risk_score::float8, p.is_flagged, p.is_uncertain_boundary
                FROM public.transactions t
                JOIN public.datasets d ON d.id = t.dataset_id
                JOIN public.accounts fa ON fa.id = t.from_account_id
                JOIN public.accounts ta ON ta.id = t.to_account_id
                LEFT JOIN public.predictions p ON p.transaction_id = t.id AND p.model_id = $2
                WHERE t.dataset_id = $1
                  AND (d.is_shared = true OR d.uploaded_by = $7)
                  AND ($3::boolean = false OR p.is_flagged = true)
                  AND ($4::float8 <= 0 OR COALESCE(p.composite_risk_score::float8, 0.0) >= $4)
                  AND ($5::text IS NULL OR fa.canonical_account_id ILIKE $5 OR ta.canonical_account_id ILIKE $5 OR COALESCE(t.tx_external_id, '') ILIKE $5)
                ORDER BY COALESCE(p.composite_risk_score, 0) DESC, t.tx_timestamp DESC
                LIMIT $6
                """,
                target_ds,
                active_model_id,
                flagged_only,
                min_risk,
                search_pat,
                limit,
                user_id,
            )
        items = []
        for r in rows:
            d = dict(r)
            tid = str(d["id"])
            _add_evidence(
                evidence_bucket,
                kind="transaction",
                entity_id=tid,
                label=f"Tx {d.get('tx_external_id') or tid[:8]} (${d.get('amount_paid_usd', 0):,.2f})",
                href=f"/transactions?search={d['sender']}",
                scope=f"Risk {d.get('composite_risk_score') or 0:.1f}",
            )
            items.append({**d, "id": tid, "tx_timestamp": d["tx_timestamp"].isoformat() if d.get("tx_timestamp") else None})
        return {"items": items, "returned_count": len(items), "bounded_limit": limit}

    if tool_name == "get_transaction_explanation":
        tx_uuid = _try_uuid(str(params.get("transaction_id") or ""))
        if not tx_uuid:
            return {"authorized": False, "error": "Invalid transaction UUID format."}
        try:
            dossier = await get_or_generate_prediction_explanation(
                pool,
                transaction_id=tx_uuid,
                requester_id=user_id,
                include_shap=False,
            )
        except (LookupError, RuntimeError, ValueError) as exc:
            return {"authorized": False, "error": str(exc)}
        _add_evidence(
            evidence_bucket,
            kind="explainability",
            entity_id=str(tx_uuid),
            label=f"XAI Dossier ({str(tx_uuid)[:8]})",
            href=f"/explainability?tx={tx_uuid}",
            scope=dossier.get("methodology"),
        )
        stat = dossier.get("statistical_evidence") or {}
        sens = dossier.get("model_sensitivity_evidence") or {}
        beh = dossier.get("behavioural_summary") or {}
        graph_ev = dossier.get("graph_evidence") or {}
        return {
            "transaction_id": str(tx_uuid),
            "methodology": dossier.get("methodology"),
            "shap_implemented_and_present": dossier.get("shap_evidence") is not None,
            "prediction_snapshot": dossier.get("prediction_snapshot"),
            "top_statistical_deviations": (stat.get("top_features") or stat.get("deviations") or [])[:6],
            "top_model_sensitivities": (sens.get("top_features") or sens.get("sensitivities") or [])[:6],
            "behavioural_summary": beh,
            "graph_evidence_summary": {
                "from_account": graph_ev.get("canonical_from"),
                "to_account": graph_ev.get("canonical_to"),
                "same_community": graph_ev.get("same_community"),
                "cluster_id": graph_ev.get("cluster_id"),
                "sender_degree": graph_ev.get("sender_degree"),
                "receiver_degree": graph_ev.get("receiver_degree"),
            },
            "limitations": dossier.get("limitations") or [],
        }

    if tool_name == "get_account_intelligence":
        ref = str(params.get("account_ref") or "").strip()
        if not ref:
            return {"error": "An account UUID or canonical identifier is required."}
        target_ds = await resolve_target_dataset_id(pool)
        if not target_ds:
            return {"error": "No active dataset available."}
        acc_uuid = _try_uuid(ref)
        async with pool.acquire() as conn:
            if acc_uuid:
                row = await conn.fetchrow(
                    """
                    SELECT a.* FROM public.accounts a
                    JOIN public.datasets d ON d.id = a.dataset_id
                    WHERE a.id = $1 AND (d.is_shared = true OR d.uploaded_by = $2)
                    """,
                    acc_uuid,
                    user_id,
                )
            else:
                row = await conn.fetchrow(
                    """
                    SELECT a.* FROM public.accounts a
                    JOIN public.datasets d ON d.id = a.dataset_id
                    WHERE a.dataset_id = $1
                      AND (d.is_shared = true OR d.uploaded_by = $3)
                      AND (a.canonical_account_id = $2 OR a.canonical_account_id ILIKE $4 OR COALESCE(a.entity_name, '') ILIKE $4)
                    ORDER BY a.account_risk_score DESC
                    LIMIT 1
                    """,
                    target_ds,
                    ref,
                    user_id,
                    f"%{ref}%",
                )
            if not row:
                return {"authorized": False, "error": "Account not found or not accessible."}
            acct = dict(row)
            tx_rows = await conn.fetch(
                """
                SELECT t.id, t.tx_timestamp, t.amount_paid_usd::float8, t.payment_format,
                       fa.canonical_account_id AS sender, ta.canonical_account_id AS receiver,
                       p.composite_risk_score::float8, p.is_flagged
                FROM public.transactions t
                JOIN public.accounts fa ON fa.id = t.from_account_id
                JOIN public.accounts ta ON ta.id = t.to_account_id
                LEFT JOIN public.predictions p ON p.transaction_id = t.id
                WHERE t.dataset_id = $1 AND (t.from_account_id = $2 OR t.to_account_id = $2)
                ORDER BY t.tx_timestamp DESC
                LIMIT 5
                """,
                acct["dataset_id"],
                acct["id"],
            )
        canon = acct["canonical_account_id"]
        aid = str(acct["id"])
        _add_evidence(
            evidence_bucket,
            kind="account",
            entity_id=aid,
            label=f"Account {canon}",
            href=f"/accounts?search={canon}",
            scope=f"{acct.get('risk_tier')} ({float(acct.get('account_risk_score') or 0):.1f})",
        )
        neighbors_summary: dict[str, Any] = {}
        try:
            cache = await graph_engine.get_or_build(acct["dataset_id"])
            sub = graph_engine.query_subgraph(cache, seed_account_id=canon, hops=1, max_nodes=16, max_edges=25)
            neighbors_summary = {"node_count": len(sub.get("nodes", [])), "edge_count": len(sub.get("edges", [])), "stats": sub.get("stats")}
        except Exception:
            neighbors_summary = {"note": "Graph cache initializing"}
        return {
            "account": {
                "id": aid,
                "canonical_account_id": canon,
                "bank_code": acct.get("bank_code"),
                "entity_name": _clean_untrusted_text(acct.get("entity_name"), 100),
                "total_in_tx": acct.get("total_in_tx"),
                "total_out_tx": acct.get("total_out_tx"),
                "total_in_usd": float(acct.get("total_in_usd") or 0),
                "total_out_usd": float(acct.get("total_out_usd") or 0),
                "self_loop_count": acct.get("self_loop_count"),
                "unique_counterparties": acct.get("unique_counterparties"),
                "cluster_id": acct.get("cluster_id"),
                "account_risk_score": float(acct.get("account_risk_score") or 0),
                "risk_tier": acct.get("risk_tier"),
                "ato_shift_score": float(acct.get("ato_shift_score") or 0),
            },
            "recent_transfers": [
                {
                    "id": str(r["id"]),
                    "tx_timestamp": r["tx_timestamp"].isoformat() if r["tx_timestamp"] else None,
                    "amount_paid_usd": r["amount_paid_usd"],
                    "payment_format": r["payment_format"],
                    "sender": r["sender"],
                    "receiver": r["receiver"],
                    "composite_risk_score": r["composite_risk_score"],
                    "is_flagged": r["is_flagged"],
                }
                for r in tx_rows
            ],
            "one_hop_graph_summary": neighbors_summary,
        }

    if tool_name == "get_fraud_alerts":
        target_ds = await resolve_target_dataset_id(pool, user_id=user_id)
        if not target_ds:
            return {"items": []}
        limit = max(1, min(8, int(params.get("limit") or 6)))
        alert_uuid = _try_uuid(str(params.get("alert_id") or "")) if params.get("alert_id") else None
        severity = str(params.get("severity") or "").strip() or None
        status_filter = str(params.get("status") or "").strip() or None
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT al.id, al.transaction_id, al.account_id, al.severity, al.status,
                       al.trigger_reason, al.raw_anomaly_score, al.composite_risk_score::float8,
                       al.is_uncertain_boundary, al.created_at,
                       ac.canonical_account_id,
                       t.amount_paid_usd::float8, t.payment_format
                FROM public.alerts al
                JOIN public.datasets d ON d.id = al.dataset_id
                JOIN public.accounts ac ON ac.id = al.account_id
                LEFT JOIN public.transactions t ON t.id = al.transaction_id
                WHERE al.dataset_id = $1
                  AND (d.is_shared = true OR d.uploaded_by = $6)
                  AND ($2::uuid IS NULL OR al.id = $2)
                  AND ($3::text IS NULL OR al.severity = $3)
                  AND ($4::text IS NULL OR al.status = $4)
                ORDER BY al.composite_risk_score DESC, al.created_at DESC
                LIMIT $5
                """,
                target_ds,
                alert_uuid,
                severity,
                status_filter,
                limit,
                user_id,
            )
        items = []
        for r in rows:
            alid = str(r["id"])
            _add_evidence(
                evidence_bucket,
                kind="alert",
                entity_id=alid,
                label=f"Alert {r['canonical_account_id']} ({r['severity']})",
                href="/alerts",
                scope=f"Status: {r['status']} · Risk {float(r['composite_risk_score'] or 0):.1f}",
            )
            items.append({
                "id": alid,
                "transaction_id": str(r["transaction_id"]) if r["transaction_id"] else None,
                "account_id": str(r["account_id"]),
                "canonical_account_id": r["canonical_account_id"],
                "severity": r["severity"],
                "status": r["status"],
                "trigger_reason": _clean_untrusted_text(r["trigger_reason"], 220),
                "raw_anomaly_score": r["raw_anomaly_score"],
                "composite_risk_score": r["composite_risk_score"],
                "is_uncertain_boundary": r["is_uncertain_boundary"],
                "amount_paid_usd": r["amount_paid_usd"],
                "payment_format": r["payment_format"],
            })
        return {"alerts": items, "count": len(items)}

    if tool_name == "get_graph_network_summary":
        target_ds = await resolve_target_dataset_id(pool, user_id=user_id)
        if not target_ds:
            return {"error": "No active dataset found."}
        seed_canon: str | None = None
        seed_ref = str(params.get("seed_account_ref") or "").strip()
        if seed_ref:
            su = _try_uuid(seed_ref)
            async with pool.acquire() as conn:
                if su:
                    seed_canon = await conn.fetchval(
                        """
                        SELECT a.canonical_account_id FROM public.accounts a
                        JOIN public.datasets d ON d.id = a.dataset_id
                        WHERE a.id = $1 AND a.dataset_id = $2 AND (d.is_shared = true OR d.uploaded_by = $3)
                        """,
                        su,
                        target_ds,
                        user_id,
                    )
                else:
                    seed_canon = await conn.fetchval(
                        """
                        SELECT a.canonical_account_id FROM public.accounts a
                        JOIN public.datasets d ON d.id = a.dataset_id
                        WHERE a.dataset_id = $2 AND (d.is_shared = true OR d.uploaded_by = $3)
                          AND (a.canonical_account_id = $1 OR a.canonical_account_id ILIKE $4)
                        ORDER BY a.account_risk_score DESC LIMIT 1
                        """,
                        seed_ref,
                        target_ds,
                        user_id,
                        f"%{seed_ref}%",
                    )
            if not seed_canon:
                return {"authorized": False, "error": "Seed account not found or inaccessible."}
        hops = max(1, min(3, int(params.get("hops") or 2)))
        min_risk = max(0.0, min(100.0, float(params.get("min_risk_score") or 0.0)))
        cache = await graph_engine.get_or_build(target_ds)
        sub = graph_engine.query_subgraph(
            cache,
            seed_account_id=seed_canon,
            hops=hops,
            max_nodes=25,
            max_edges=40,
            min_risk_score=min_risk,
        )
        clusters = graph_engine.get_clusters_summary(cache, limit=6)
        _add_evidence(
            evidence_bucket,
            kind="graph",
            entity_id=seed_canon or str(target_ds),
            label=f"Graph ({seed_canon or 'Global Network'})",
            href=f"/graph{f'?seed={seed_canon}' if seed_canon else ''}",
            scope=f"Nodes: {len(sub.get('nodes', []))} · Edges: {len(sub.get('edges', []))}",
        )
        return {
            "seed_account_canonical": seed_canon,
            "stats": sub.get("stats"),
            "sample_nodes": [
                {
                    "id": n.get("id"),
                    "risk_score": n.get("risk_score"),
                    "risk_tier": n.get("risk_tier"),
                    "cluster_id": n.get("cluster_id"),
                    "in_degree": n.get("in_degree"),
                    "out_degree": n.get("out_degree"),
                    "total_volume_usd": n.get("total_volume_usd"),
                }
                for n in (sub.get("nodes") or [])[:12]
            ],
            "sample_edges": [
                {
                    "source": e.get("source"),
                    "target": e.get("target"),
                    "amount_usd": e.get("amount_usd"),
                    "is_flagged": e.get("is_flagged"),
                    "composite_risk_score": e.get("composite_risk_score"),
                }
                for e in (sub.get("edges") or [])[:12]
            ],
            "top_clusters": clusters[:6],
        }

    if tool_name == "get_investigation_case_summary":
        case_uuid = _try_uuid(str(params.get("case_id") or "")) if params.get("case_id") else None
        async with pool.acquire() as conn:
            if case_uuid:
                case_row = await conn.fetchrow(
                    """
                    SELECT c.id, c.case_number, c.title, c.description, c.objective,
                           c.priority, c.status, c.created_at, c.updated_at,
                           a.canonical_account_id AS primary_account_canonical
                    FROM public.investigation_cases c
                    LEFT JOIN public.accounts a ON a.id = c.primary_account_id
                    WHERE c.id = $1 AND c.owner_id = $2
                    """,
                    case_uuid,
                    user_id,
                )
                if not case_row:
                    return {"authorized": False, "error": "Investigation case not found or access denied for current user."}
                ev_rows = await conn.fetch(
                    """
                    SELECT evidence_type, reference_id, caption, created_at
                    FROM public.case_evidence WHERE case_id = $1 ORDER BY created_at DESC LIMIT 8
                    """,
                    case_uuid,
                )
                note_rows = await conn.fetch(
                    """
                    SELECT content_markdown, created_at
                    FROM public.case_notes WHERE case_id = $1 AND author_id = $2 ORDER BY created_at DESC LIMIT 5
                    """,
                    case_uuid,
                    user_id,
                )
                rep_cnt = await conn.fetchval("SELECT count(*) FROM public.investigation_reports WHERE case_id = $1", case_uuid)
                _add_evidence(
                    evidence_bucket,
                    kind="case",
                    entity_id=str(case_uuid),
                    label=f"Case {case_row['case_number']}",
                    href="/investigations",
                    scope=f"{case_row['status']} · {case_row['priority']}",
                )
                return {
                    "authorized": True,
                    "case": {
                        "id": str(case_row["id"]),
                        "case_number": case_row["case_number"],
                        "title": _clean_untrusted_text(case_row["title"], 140),
                        "description": _clean_untrusted_text(case_row["description"], 300),
                        "objective": _clean_untrusted_text(case_row["objective"], 220),
                        "priority": case_row["priority"],
                        "status": case_row["status"],
                        "primary_account_canonical": case_row["primary_account_canonical"],
                        "report_count": int(rep_cnt or 0),
                    },
                    "evidence_items": [
                        {
                            "evidence_type": er["evidence_type"],
                            "reference_id": er["reference_id"],
                            "caption": _clean_untrusted_text(er["caption"], 160),
                        }
                        for er in ev_rows
                    ],
                    "recent_notes": [
                        {"excerpt": _clean_untrusted_text(nr["content_markdown"], 240), "created_at": nr["created_at"].isoformat()}
                        for nr in note_rows
                    ],
                }
            else:
                cases = await conn.fetch(
                    """
                    SELECT id, case_number, title, priority, status, updated_at
                    FROM public.investigation_cases
                    WHERE owner_id = $1 AND archived_at IS NULL
                    ORDER BY updated_at DESC LIMIT 6
                    """,
                    user_id,
                )
                out = []
                for c in cases:
                    cid = str(c["id"])
                    _add_evidence(
                        evidence_bucket,
                        kind="case",
                        entity_id=cid,
                        label=f"Case {c['case_number']}",
                        href="/investigations",
                        scope=f"{c['status']} · {c['priority']}",
                    )
                    out.append({
                        "id": cid,
                        "case_number": c["case_number"],
                        "title": _clean_untrusted_text(c["title"], 140),
                        "priority": c["priority"],
                        "status": c["status"],
                        "updated_at": c["updated_at"].isoformat(),
                    })
                return {"authorized": True, "owned_cases": out, "count": len(out)}

    if tool_name == "get_investigation_report_summary":
        case_uuid = _try_uuid(str(params.get("case_id") or "")) if params.get("case_id") else None
        rep_uuid = _try_uuid(str(params.get("report_id") or "")) if params.get("report_id") else None
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT r.id, r.case_id, r.format, r.report_version, r.status,
                       r.file_sha256, r.file_size_bytes, r.summary_metrics, r.created_at,
                       c.case_number, c.title AS case_title
                FROM public.investigation_reports r
                JOIN public.investigation_cases c ON c.id = r.case_id
                WHERE c.owner_id = $1
                  AND ($2::uuid IS NULL OR r.case_id = $2)
                  AND ($3::uuid IS NULL OR r.id = $3)
                ORDER BY r.created_at DESC
                LIMIT 6
                """,
                user_id,
                case_uuid,
                rep_uuid,
            )
        items = []
        for r in rows:
            rid = str(r["id"])
            _add_evidence(
                evidence_bucket,
                kind="report",
                entity_id=rid,
                label=f"Report {r['case_number']} v{r['report_version']} ({r['format'].upper()})",
                href="/reports",
                scope=f"SHA-256 {(r['file_sha256'] or '')[:12]}",
            )
            items.append({
                "id": rid,
                "case_id": str(r["case_id"]),
                "case_number": r["case_number"],
                "case_title": _clean_untrusted_text(r["case_title"], 120),
                "format": r["format"],
                "report_version": r["report_version"],
                "status": r["status"],
                "sha256_prefix": (r["file_sha256"] or "")[:16],
                "summary_metrics": _parse_json_safe(r["summary_metrics"]),
                "created_at": r["created_at"].isoformat(),
            })
        return {"authorized": True, "reports": items, "count": len(items)}

    if tool_name == "get_dataset_governance":
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT id, name, source_type, is_shared, total_rows, operational_rows, illicit_count,
                       validation_status, processing_status, min_timestamp, max_timestamp,
                       train_cutoff_ts, val_cutoff_ts, quality_summary, is_active
                FROM public.datasets
                WHERE is_shared = true OR uploaded_by = $1
                ORDER BY is_active DESC, created_at DESC
                LIMIT 5
                """,
                user_id,
            )
        items = []
        for r in rows:
            did = str(r["id"])
            _add_evidence(
                evidence_bucket,
                kind="dataset",
                entity_id=did,
                label=f"Dataset: {r['name']}",
                href="/datasets",
                scope=f"{int(r['operational_rows'] or 0):,} analyzed / {int(r['total_rows'] or 0):,} source",
            )
            items.append({
                "id": did,
                "name": _clean_untrusted_text(r["name"], 120),
                "source_type": r["source_type"],
                "is_active": r["is_active"],
                "total_source_rows": r["total_rows"],
                "operational_analyzed_rows": r["operational_rows"],
                "illicit_count": r["illicit_count"],
                "validation_status": r["validation_status"],
                "processing_status": r["processing_status"],
                "min_timestamp": r["min_timestamp"].isoformat() if r["min_timestamp"] else None,
                "max_timestamp": r["max_timestamp"].isoformat() if r["max_timestamp"] else None,
                "train_cutoff_ts": r["train_cutoff_ts"].isoformat() if r["train_cutoff_ts"] else None,
                "val_cutoff_ts": r["val_cutoff_ts"].isoformat() if r["val_cutoff_ts"] else None,
                "quality_summary": _parse_json_safe(r["quality_summary"]),
            })
        return {"datasets": items}

    if tool_name == "get_replay_sessions_status":
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT rs.id, rs.status, rs.speed_multiplier::float8, rs.start_row_index,
                       rs.current_row_index, rs.end_row_index, rs.processed_count,
                       rs.alerts_generated, rs.created_at, d.name AS dataset_name
                FROM public.replay_sessions rs
                JOIN public.datasets d ON d.id = rs.dataset_id
                WHERE rs.initiated_by = $1 OR d.is_shared = true
                ORDER BY rs.created_at DESC
                LIMIT 5
                """,
                user_id,
            )
        _add_evidence(
            evidence_bucket,
            kind="page",
            entity_id="replay",
            label="Transaction Replay",
            href="/transactions/replay",
            scope=f"{len(rows)} recent sessions",
        )
        return {
            "sessions": [
                {
                    "id": str(r["id"]),
                    "status": r["status"],
                    "speed_multiplier": r["speed_multiplier"],
                    "processed_count": r["processed_count"],
                    "alerts_generated": r["alerts_generated"],
                    "dataset_name": r["dataset_name"],
                    "created_at": r["created_at"].isoformat(),
                }
                for r in rows
            ]
        }

    if tool_name == "get_model_evaluation_and_experiments":
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT e.id AS experiment_id, e.name, e.algorithm, e.feature_tier, e.normal_sample_limit,
                       e.hyperparameters, e.status, e.train_runtime_sec::float8,
                       m.id AS model_id, m.version_tag, m.is_active,
                       ev.split_name, ev.precision_score::float8, ev.recall_score::float8,
                       ev.f1_score::float8, ev.average_precision::float8,
                       ev.fpr::float8, ev.confusion_matrix, ev.inference_p50_ms::float8,
                       ev.inference_p95_ms::float8
                FROM public.ml_experiments e
                JOIN public.datasets d ON d.id = e.dataset_id
                LEFT JOIN public.ml_models m ON m.experiment_id = e.id
                LEFT JOIN public.ml_evaluations ev ON ev.model_id = m.id AND ev.split_name = 'test'
                WHERE d.is_shared = true OR e.created_by = $1
                ORDER BY e.created_at DESC
                LIMIT 10
                """,
                user_id,
            )
        _add_evidence(
            evidence_bucket,
            kind="page",
            entity_id="evaluation",
            label="Model Evaluation Matrix",
            href="/evaluation",
            scope=f"{len(rows)} evaluated runs",
        )
        items = []
        for r in rows:
            d = dict(r)
            items.append({
                "experiment_id": str(d["experiment_id"]),
                "name": d["name"],
                "algorithm": d["algorithm"],
                "feature_tier": d["feature_tier"],
                "normal_sample_limit": d["normal_sample_limit"],
                "version_tag": d["version_tag"],
                "is_active": bool(d["is_active"]),
                "split_name": d["split_name"],
                "precision": d["precision_score"],
                "recall": d["recall_score"],
                "f1": d["f1_score"],
                "average_precision": d["average_precision"],
                "fpr": d["fpr"],
                "confusion_matrix": _parse_json_safe(d["confusion_matrix"]),
                "train_runtime_sec": d["train_runtime_sec"],
                "inference_p50_ms": d["inference_p50_ms"],
                "inference_p95_ms": d["inference_p95_ms"],
            })
        return {"experiments": items}

    return {"error": f"Unsupported read-only tool requested: {tool_name}"}


async def resolve_page_context_for_prompt(
    pool: asyncpg.Pool,
    *,
    user_id: UUID,
    context: AssistantContextInput | None,
    evidence_bucket: dict[str, dict[str, Any]],
) -> tuple[str, dict[str, Any]]:
    """Verify user-provided page context server-side and build minimized prompt context."""
    if not context:
        return "Context: General FraudGraph AI Workspace (no specific entity selected).", {"context_type": "general"}

    ctype = context.context_type
    cid = (context.context_id or "").strip()
    meta: dict[str, Any] = {
        "context_type": ctype,
        "context_id": cid[:120] if cid else None,
        "label": _clean_untrusted_text(context.label, 140) if context.label else None,
        "route": context.route[:100] if context.route else None,
    }

    payload: dict[str, Any] = {"context_type": ctype, "route": meta["route"]}

    if ctype in {"dashboard", "general"}:
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_dashboard_summary", args={}, evidence_bucket=evidence_bucket)
    elif ctype in {"transaction", "explainability"} and cid:
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_transaction_explanation", args={"transaction_id": cid}, evidence_bucket=evidence_bucket)
    elif ctype == "account" and cid:
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_account_intelligence", args={"account_ref": cid}, evidence_bucket=evidence_bucket)
    elif ctype == "alert" and cid:
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_fraud_alerts", args={"alert_id": cid}, evidence_bucket=evidence_bucket)
    elif ctype == "alerts":
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_fraud_alerts", args={"limit": 5}, evidence_bucket=evidence_bucket)
    elif ctype == "graph":
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_graph_network_summary", args={"seed_account_ref": cid}, evidence_bucket=evidence_bucket)
    elif ctype == "case" and cid:
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_investigation_case_summary", args={"case_id": cid}, evidence_bucket=evidence_bucket)
    elif ctype == "investigations":
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_investigation_case_summary", args={}, evidence_bucket=evidence_bucket)
    elif ctype in {"reports", "report"}:
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_investigation_report_summary", args={"report_id": cid} if ctype == "report" and cid else {}, evidence_bucket=evidence_bucket)
    elif ctype in {"datasets", "dataset"}:
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_dataset_governance", args={}, evidence_bucket=evidence_bucket)
    elif ctype == "replay":
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_replay_sessions_status", args={}, evidence_bucket=evidence_bucket)
    elif ctype in {"ml_lab", "evaluation"}:
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="get_model_evaluation_and_experiments", args={}, evidence_bucket=evidence_bucket)
    elif ctype == "transactions":
        payload["data"] = await execute_ai_tool(pool, user_id=user_id, tool_name="search_transactions", args={"limit": 5, "flagged_only": True}, evidence_bucket=evidence_bucket)

    serialized = json.dumps(payload, default=str)
    if len(serialized) > 6500:
        serialized = serialized[:6500] + "...[truncated]"
    block = f'<retrieved_application_data type="untrusted_record">\n{serialized}\n</retrieved_application_data>'
    return block, meta


def suggested_questions_for_context(context_type: str | None) -> list[dict[str, str]]:
    """Return genuinely supported contextual starter prompts."""
    mapping: dict[str, list[dict[str, str]]] = {
        "dashboard": [
            {"label": "Summarize dashboard", "prompt": "Summarize the current dashboard metrics, dataset scope, and active One-Class SVM model.", "context_type": "dashboard"},
            {"label": "Flagged percentage", "prompt": "What percentage of analyzed transactions were flagged and how are high-risk accounts broken down?", "context_type": "dashboard"},
            {"label": "Explain One-Class SVM", "prompt": "Explain how One-Class SVM detects anomalies in FraudGraph AI without fraud labels during training.", "context_type": "dashboard"},
        ],
        "transaction": [
            {"label": "Summarize transaction", "prompt": "Summarize this selected transaction, its risk indicators, and observed features.", "context_type": "transaction"},
            {"label": "Explain score & evidence", "prompt": "Explain why this transaction received its anomaly score and list the available supporting evidence.", "context_type": "transaction"},
        ],
        "explainability": [
            {"label": "Break down 3-layer XAI", "prompt": "Explain the statistical Z-score deviations, perturbation sensitivity, and graph evidence for this transaction.", "context_type": "explainability"},
            {"label": "Limitations & verification", "prompt": "What are the limitations of this anomaly explanation and what should a human analyst verify next?", "context_type": "explainability"},
        ],
        "graph": [
            {"label": "Summarize account network", "prompt": "Summarize the current financial network topology, cluster statistics, and key hub relationships.", "context_type": "graph"},
            {"label": "Interpret network indicators", "prompt": "What do the observed graph metrics and community structures indicate for further review?", "context_type": "graph"},
        ],
        "account": [
            {"label": "Account behaviour profile", "prompt": "Summarize this account's observed volume, counterparty diversity, ATO shift score, and connected entities.", "context_type": "account"},
        ],
        "alert": [
            {"label": "Summarize alert evidence", "prompt": "Summarize this suspicious activity alert and explain which observed indicators require analyst review.", "context_type": "alert"},
        ],
        "alerts": [
            {"label": "Triage open alerts", "prompt": "Summarize the highest-priority open suspicious activity alerts currently awaiting analyst review.", "context_type": "alerts"},
        ],
        "case": [
            {"label": "Summarize case evidence", "prompt": "Summarize the case overview, linked evidence items, and recent investigator notes, distinguishing verified facts from areas to review.", "context_type": "case"},
            {"label": "Draft case summary", "prompt": "Draft a structured investigation summary requiring analyst verification based strictly on this case's evidence.", "context_type": "case"},
        ],
        "investigations": [
            {"label": "Review owned cases", "prompt": "Summarize my active investigation cases and suggest structured review steps.", "context_type": "investigations"},
        ],
        "evaluation": [
            {"label": "Compare evaluated models", "prompt": "Compare One-Class SVM feature-tier ablations against Isolation Forest and Local Outlier Factor using held-out test metrics.", "context_type": "evaluation"},
            {"label": "Explain Precision & Recall", "prompt": "Explain why Average Precision and recall behave as they do under extreme 0.177% positive prevalence.", "context_type": "evaluation"},
        ],
        "ml_lab": [
            {"label": "Explain experiments", "prompt": "Explain the configured One-Class SVM, Isolation Forest, and Local Outlier Factor experiments.", "context_type": "ml_lab"},
        ],
        "datasets": [
            {"label": "Dataset provenance", "prompt": "Explain the difference between the full IBM AML HI-Small source dataset and the analyzed operational slice.", "context_type": "datasets"},
        ],
    }
    defaults = [
        {"label": "Summarize dashboard", "prompt": "Summarize the current FraudGraph AI dashboard metrics, dataset scope, and open alerts.", "context_type": "general"},
        {"label": "Explain One-Class SVM", "prompt": "Explain One-Class SVM anomaly detection and why an anomaly score is not proof of fraud.", "context_type": "general"},
        {"label": "Compare models", "prompt": "Compare One-Class SVM vs Isolation Forest and Local Outlier Factor on held-out evaluation metrics.", "context_type": "general"},
        {"label": "Explore graph analytics", "prompt": "Summarize how FraudGraph AI analyzes multi-hop financial networks and clusters.", "context_type": "general"},
    ]
    return mapping.get(context_type or "general", defaults)
