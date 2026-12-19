# FraudGraph AI — Implemented API Documentation

**Document ID:** `FG-P4-DOC-09`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  
**OpenAPI Docs (Dev Only):** `/api/docs` | **Base Prefix:** `/api/v1`  

---

## 1. Implemented Phase 4 Endpoints

*(All protected routes require `Authorization: Bearer <Supabase ES256 JWT>` and return standardized `{ "error": { "code", "message", "request_id", "details" } }` envelopes on `401`/`403`/`404`/`422`/`429`/`503`.)*

| Method & Path | Auth | Purpose & Genuine Behaviour | DB / Storage Deps |
|---|---|---|---|
| `GET /api/v1/health` | Public | Liveness + optional `?check_db=true` live PostgreSQL probe (`ml_model_loaded: false`, `graph_engine_ready: false`) | `db_manager` |
| `GET /api/v1/health/ready` | Public | Readiness probe (`SELECT 1` + public table count + connection mode) | `db_manager` |
| `GET /api/v1/auth/me` | Bearer JWT | Returns verified investigator profile (syncs `user_profiles` defensively if absent) | `user_profiles` |
| `GET /api/v1/profile` | Bearer JWT | Retrieves authenticated user's profile | `user_profiles` |
| `PATCH /api/v1/profile` | Bearer JWT + Rate Limit | Updates `display_name` + records `audit_logs` | `user_profiles`, `audit_logs` |
| `GET /api/v1/preferences` | Bearer JWT | Retrieves persistent theme, reduced-motion, default graph mode, and node cap | `user_preferences` |
| `PATCH /api/v1/preferences` | Bearer JWT + Rate Limit | Updates persistent preferences + records `audit_logs` | `user_preferences`, `audit_logs` |
| `GET /api/v1/datasets` | Bearer JWT | Paginated (`<=200`) list of shared + owner datasets | `datasets` |
| `GET /api/v1/datasets/{id}` | Bearer JWT | Retrieves accessible dataset metadata & processing status | `datasets` |
| `POST /api/v1/datasets/upload-prepare` | Bearer JWT + Storage Limit | Validates `.csv`/`.parquet` filename & `<= 45 MiB` cap; returns signed upload URL under `<user_id>/` | Storage `datasets` |
| `POST /api/v1/datasets` | Bearer JWT + Rate Limit | Registers dataset metadata (`validation_status='pending'`, `processing_status='registered'`) | `datasets`, `audit_logs` |
| `POST /api/v1/storage/signed-url` | Bearer JWT + Storage Limit | Issues 30–600s signed download URL for `datasets`/`evidence`/`reports` after strict `<user_id>/` ownership check (`models` blocked) | Private Storage |
| `DELETE /api/v1/storage/object` | Bearer JWT + Storage Limit | Deletes owner-scoped object & writes `audit_logs` | Private Storage, `audit_logs` |
| `GET /api/v1/jobs` | Bearer JWT | Lists owner's persistent `background_jobs` | `background_jobs` |
| `POST /api/v1/jobs` | Bearer JWT + Rate Limit | Queues `background_jobs` row (`status='queued'`, `202 Accepted`) without faking execution | `background_jobs` |
| `GET /api/v1/jobs/{id}` | Bearer JWT | Retrieves owner-scoped job status | `background_jobs` |
| `GET /api/v1/replay/sessions` | Bearer JWT | Lists owner's `replay_sessions` | `replay_sessions` |
| `POST /api/v1/replay/sessions` | Bearer JWT + Rate Limit | Creates `idle` replay session row (`201 Created`) without simulating transactions | `replay_sessions`, `datasets` |

**Planned Endpoints (Intentionally Absent Until Phases 5–8):** `/transactions/*`, `/inference/*`, `/accounts/*`, `/graph/*`, `/ml/*`, `/alerts/*`, `/xai/*`, `/cases/*`, `/dashboard/*`.
