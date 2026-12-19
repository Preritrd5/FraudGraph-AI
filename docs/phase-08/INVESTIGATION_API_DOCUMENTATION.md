# FraudGraph AI — Phase 8 Investigation API Documentation

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Verified Registered FastAPI Routes:** `74` total routes (`app.main.app`)

---

## 1. Explainable AI & Human Review Endpoints

| Method | Route Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/predictions/{transaction_id}/explain` | Retrieve cached/computed 3-layer explanation (`statistical`, `sensitivity`/`shap`, `graph`, `limitations`) using original `model_id` |
| `POST` | `/api/v1/predictions/{transaction_id}/explain` | Compute synchronous KernelSHAP or queue `shap_explanation` job in `background_jobs` |
| `GET` | `/api/v1/predictions/{transaction_id}/explanations` | List persisted versioned explanation snapshots |
| `GET` | `/api/v1/alerts/{alert_id}/reviews` | Retrieve chronological human verification verdicts for alert |
| `POST` | `/api/v1/alerts/{alert_id}/review` | Submit validated analyst disposition + optional case linkage |

---

## 2. Cases, Linking, Evidence, Notes, Timeline & PDF Report Endpoints

| Method | Route Path | Purpose |
|---|---|---|
| `GET` / `POST` | `/api/v1/cases` | Search/filter/paginate owner cases; create `FG-YYYYMMDD-XXXXXX` dossier with entity links |
| `GET` / `PATCH` | `/api/v1/cases/{case_id}` | Full dossier load & metadata editing |
| `POST` | `/api/v1/cases/{case_id}/status` | Validated state transition (`ALLOWED_CASE_TRANSITIONS`, closing, reopening, archiving) |
| `POST` | `/api/v1/cases/{case_id}/links` | Link verified `alert`, `account`, or `transaction` atomically |
| `POST` | `/api/v1/cases/{case_id}/evidence` | Attach structured XAI, graph snapshot, transaction, or account evidence (`409` dup prevention) |
| `POST` | `/api/v1/cases/{case_id}/evidence/upload` | Authenticated multipart upload (`<= 10 MB`) to private `evidence` bucket with SHA-256 |
| `DELETE` | `/api/v1/cases/{case_id}/evidence/{evidence_id}` | Remove evidence + clean Storage object + record history |
| `POST` / `PATCH` | `/api/v1/cases/{case_id}/notes` & `/{note_id}` | Create notes; edit while archiving prior wording in `case_note_revisions` |
| `GET` | `/api/v1/cases/{case_id}/timeline` | Chronological append-only `case_history_events` |
| `POST` / `GET` | `/api/v1/cases/{case_id}/reports` | Generate PDF/MD/JSON report v1..vN in `reports` bucket; list versions |
| `GET` | `/api/v1/cases/{case_id}/reports/{report_id}/download` | Issue time-limited signed URL strictly for case owner |
