# FraudGraph AI — Phase 8 Human Verification Workflow Report

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Backend Endpoints:** `GET /api/v1/alerts/{alert_id}`, `GET /api/v1/alerts/{alert_id}/reviews`, `POST /api/v1/alerts/{alert_id}/review` (`backend/app/api/v1/alerts.py`)  
**PostgreSQL Table:** `public.human_reviews` + `public.alerts`  
**Frontend Workspace:** `frontend/src/app/alerts/page.tsx`

---

## 1. Rich Human Disposition States & State Preservation

`POST /api/v1/alerts/{alert_id}/review` supports domain-aligned verification outcomes:
- `suspicious_further_investigation` (-> alert `escalated`)
- `under_review` / `uncertain` / `inconclusive` (-> alert `under_review`)
- `no_suspicious_evidence` / `false_positive` (-> alert `dismissed`)
- `confirmed_suspicious` (-> alert `escalated`)
- `pending_review` / `review_completed` (-> alert `acknowledged`)

Every submission atomically:
1. Preserves `previous_alert_status`, `next_alert_status`, authenticated `reviewer_id`, `verdict`, `rationale`, `evidence_references`, and optional `linked_case_id` in `public.human_reviews`.
2. Links the alert cleanly into `case_linked_alerts` and appends a server-side `human_review_recorded` event into `case_history_events` when a case is linked.
3. Appends an immutable record to `public.audit_logs`.
4. **Never alters** `public.predictions.raw_anomaly_score`, `composite_risk_score`, or `transactions.is_laundering` ground-truth labels, nor triggers automated online retraining.
