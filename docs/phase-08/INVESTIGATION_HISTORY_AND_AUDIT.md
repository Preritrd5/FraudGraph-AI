# FraudGraph AI — Phase 8 Investigation History & Audit Report

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Database Tables:** `public.case_note_revisions`, `public.case_history_events`, `public.audit_logs`

---

## 1. Note Revision Preservation (`case_note_revisions`)

Editing any investigator note inside `PATCH /api/v1/cases/{case_id}/notes/{note_id}` executes atomically inside a PostgreSQL transaction:
1. Inserts the existing `content_markdown`, `editor_id`, and incrementing `revision_number` into `public.case_note_revisions`.
2. Updates `public.case_notes` with new markdown content.
3. Appends a `note_edited` record to `case_history_events`.

Frontend users render plain escaped text (`whitespace-pre-wrap`) with expandable `<details>` revision history lists—preventing raw HTML injection / XSS and silently overwritten notes.

---

## 2. Server-Controlled Chronological Timeline (`case_history_events`)

- `case_history_events` enforces RLS `GRANT SELECT ON public.case_history_events TO authenticated` with zero `INSERT`, `UPDATE`, or `DELETE` privileges for browser clients—records can only be written server-side by authenticated FastAPI handlers using `now()` server timestamps.
- Events tracked: `case_created`, `case_updated`, `status_changed`, `case_closed`, `case_reopened`, `case_archived`, `alert_linked`, `account_linked`, `transaction_linked`, `evidence_added`, `evidence_file_uploaded`, `evidence_removed`, `note_created`, `note_edited`, `human_review_recorded`, and `report_generated`.
- Plainly documented as server-enforced append-only auditing without fabricated blockchain/cryptographic tamper-proof claims.
