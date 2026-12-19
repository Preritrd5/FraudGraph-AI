# FraudGraph AI — Phase 8 Investigation Case Management Report

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Backend Endpoints:** `/api/v1/cases*` (`backend/app/api/v1/cases.py`)  
**PostgreSQL Tables:** `investigation_cases`, `case_linked_alerts`, `case_linked_accounts`, `case_linked_transactions`  
**Frontend Workspace:** `frontend/src/app/investigations/page.tsx`

---

## 1. Transactional Lifecycle & Validated Transition Matrix

Case status transitions enforce `ALLOWED_CASE_TRANSITIONS` server-side across:
`open`, `under_investigation`, `in_review`, `pending_review`, `escalated`, `resolved`, `closed`, `closed_confirmed`, `closed_false_positive`, and `archived` (including controlled reopening from `resolved`/`closed*`/`archived` back to `open` or `under_investigation`, while rejecting unpermitted jumps).

Key implemented guarantees:
- **Unique Server-Generated Case References:** `FG-YYYYMMDD-XXXXXX` generated cleanly server-side without hardcoded fixture rows.
- **Strict Owner Isolation:** `_assert_case_owner()` verifies `owner_id = current_user.user_id` on every GET/PATCH/POST/DELETE endpoint cleanly backed by PostgreSQL Row Level Security.
- **No Unrecoverable Accidental Erasure:** Case workflows archive (`archived_at`) and track closure timestamps (`closed_at`, `closed_by`, `closure_reason`) rather than encouraging audit-destroying deletion.
- **Atomic Entity Linking:** Supports multiple linked alerts, accounts, and transactions per case with database uniqueness constraints preventing duplicates.
