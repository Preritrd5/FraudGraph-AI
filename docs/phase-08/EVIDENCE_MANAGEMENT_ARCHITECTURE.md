# FraudGraph AI — Phase 8 Evidence Management Architecture

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Backend Endpoints:** `POST /api/v1/cases/{id}/evidence`, `POST /api/v1/cases/{id}/evidence/upload`, `DELETE /api/v1/cases/{id}/evidence/{eid}`  
**Storage Bucket:** Private `evidence` bucket (`10 MB` cap, MIME whitelist: PNG, JPEG, PDF, JSON, TXT, CSV)

---

## 1. Supported Evidence Types & Integrity Controls

`public.case_evidence` accepts structured evidence types:
`transaction`, `account`, `alert`, `prediction`, `statistical_explanation`, `model_explanation`, `graph_finding`, `graph_snapshot`, `note`, and `file`.

Safeguards enforced on every attachment:
1. **Source Verification:** Account, transaction, and alert references are checked via `_verify_accessible_entity()` against accessible datasets (`404` on invalid/inaccessible UUIDs).
2. **Duplicate Prevention:** Partial unique index `uq_case_evidence_ref (case_id, evidence_type, reference_id)` prevents duplicate entity/snapshot attachments cleanly (`409 Conflict`).
3. **Cryptographic Content Hashing:** Every structured snapshot and uploaded binary receives a computed SHA-256 checksum (`integrity_sha256`).
4. **Atomic Upload Cleanup:** If database insertion fails after Supabase Storage object upload in `upload_case_evidence_file()`, the backend removes the orphaned Storage object automatically inside `except`.
5. **Immutable Original Financial Records:** Evidence records preserve historical context (`dataset_version`, `model_version`, `historical_context`) without mutating ledger transactions or predictions.
