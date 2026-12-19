# FraudGraph AI — Phase 8 Supabase Investigation Integration

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Migration:** `supabase/migrations/202612140001_phase8_explanations_and_investigation_workflows.sql`  
**Verified Live State:** `25` public PostgreSQL tables (`25/25` RLS enabled), `4` private Storage buckets, `10` Realtime tables

---

## 1. Schema Additions Applied Non-Destructively via Migration `0004`

- **New Tables Added:** `prediction_explanations`, `case_linked_alerts`, `case_linked_accounts`, `case_linked_transactions`, `case_note_revisions`, `case_history_events`.
- **Extended Existing Tables:** `human_reviews` (`review_status`, `previous_alert_status`, `next_alert_status`, `evidence_references`, `linked_case_id`), `investigation_cases` (`objective`, `closed_at`, `closed_by`, `closure_reason`, `archived_at`, widened lifecycle constraints), `case_evidence` (`dataset_version`, `model_version`, `historical_context`, `integrity_sha256`, `uq_case_evidence_ref`), and `investigation_reports` (`'pdf'` format, `report_version`, `status`, `file_sha256`, `file_size_bytes`, `evidence_snapshot_refs`, `uq_case_report_version`).
- **Private Storage Buckets:** `evidence` (PNG/JPEG/PDF/JSON/TXT/CSV `<= 10 MB`) & `reports` (PDF/MD/JSON `<= 10 MB`) enforce `<owner_id>/...` path isolation; downloads issue expiring signed URLs.
- **Realtime Subscriptions:** Added `case_evidence`, `case_notes`, `investigation_reports`, `prediction_explanations`, and `case_history_events` to `supabase_realtime`, consumed by `usePlatformRealtime.ts`.
