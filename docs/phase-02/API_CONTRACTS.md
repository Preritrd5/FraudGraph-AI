# FraudGraph AI — REST API Contracts & Replay Architecture

**Document ID:** `FG-P2-DOC-12`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Base Prefix:** `/api/v1` (FastAPI) | **Content-Type:** `application/json` (except multipart uploads)  

---

## 1. Standardized Error Envelope & Pagination

Every error across FastAPI uses a uniform structure (`SEC-12` — zero stack traces or env leaks):
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error summary",
    "request_id": "req_01J...",
    "details": []
  }
}
```
Paginated list endpoints accept `?page=1&page_size=50&sort_by=...&sort_dir=desc` (`1 <= page_size <= 200`) and return `{ "items": [...], "total": int, "page": int, "page_size": int, "has_next": bool }`.

---

## 2. Endpoint Contract Matrix (All 17 Required API Modules)

*(All `/api/v1/*` routes except `GET /api/v1/health` require a valid Supabase Bearer JWT verified server-side.)*

| Module | Method & Path | Purpose | Auth / Authz | Key Request / Query | Key Response DTO | Validation & Deps |
|---|---|---|---|---|---|---|
| **Health** | `GET /api/v1/health` | Service, DB pool, active model & disk readiness check | Public (non-sensitive summary only) | None | `{ status, db_ok, active_model_id, dataset_id }` | Checks Supavisor pool + active `.joblib` loaded |
| **Auth** | `GET /api/v1/auth/me` | Verify JWT & return synchronized investigator profile | Bearer JWT | None | `{ id, email, display_name, role }` | `user_profiles` |
| **Profile & Prefs** | `GET /api/v1/preferences`<br/>`PATCH /api/v1/preferences` | Fetch or update persistent theme, reduced-motion, graph mode/cap | Bearer JWT (`auth.uid() = user_id`) | `{ theme?, reduced_motion?, default_graph_mode?, graph_node_cap? }` | Updated `UserPreferencesDTO` | Pydantic enum + range `50..1500`; `user_preferences` |
| **Datasets** | `POST /api/v1/datasets/upload`<br/>`GET /api/v1/datasets`<br/>`POST /api/v1/datasets/{id}/activate` | Validate & ingest CSV/Parquet dataset; list quality manifests; switch active dataset | Bearer JWT | Multipart file or local server preset; size $\le 45\text{ MB}$ on Free Tier | `202 Accepted { job_id }` or `DatasetManifestDTO` | Positional 11-col check; MIME/extension guard; Pandas profiler |
| **Transactions** | `GET /api/v1/transactions`<br/>`POST /api/v1/transactions/simulate` | Filter/paginate operational ledger; submit simulated synthetic transaction for live scoring | Bearer JWT | Filters: `start_ts`, `end_ts`, `min_amount`, `max_amount`, `format`, `risk_tier`, `flagged_only` | `Paginated<TransactionWithScoreDTO>` | `limit <= 200`; `transactions` + `predictions` |
| **ML Inference** | `POST /api/v1/inference/score`<br/>`POST /api/v1/inference/batch` | Score single/batch transactions via active `OneClassSVM` pipeline | Bearer JWT (rate-limited) | `TransactionInputDTO` (validates positive amount, non-empty bank/account) | `{ raw_anomaly_score, composite_risk_score, calibrated_probability, is_flagged, is_uncertain_boundary, latency_ms }` | Active Joblib pipeline + causal state cache |
| **Historical Replay** | `POST /api/v1/replay/start`<br/>`POST /api/v1/replay/{id}/pause`<br/>`POST /api/v1/replay/{id}/resume`<br/>`POST /api/v1/replay/{id}/stop`<br/>`POST /api/v1/replay/{id}/reset`<br/>`GET /api/v1/replay/active` | Control chronological dataset replay engine | Bearer JWT | `{ dataset_id, speed_multiplier: 1|2|5|10|25, start_ts?, end_ts? }` | `ReplaySessionDTO { id, status, current_row_index, processed_count, alerts_generated, is_simulated_historical: true }` | Async background worker + `replay_sessions` + idempotent `tx_external_id` |
| **Account Intel** | `GET /api/v1/accounts`<br/>`GET /api/v1/accounts/{canonical_id}`<br/>`GET /api/v1/accounts/{canonical_id}/transactions`<br/>`GET /api/v1/accounts/{canonical_id}/counterparties` | Search accounts; fetch profile/behaviour/ATO-proxy score; full ledger; ranked neighbours | Bearer JWT | `q`, `risk_tier`, `cluster_id`, pagination | `AccountProfileDTO` (with `ato_proxy_disclaimer`), `Paginated<Tx>`, `CounterpartyDTO[]` | Indexed `accounts` + `transactions` + NetworkX stats |
| **Graph Intel** | `GET /api/v1/graph/subgraph`<br/>`GET /api/v1/graph/expand/{canonical_id}`<br/>`GET /api/v1/graph/clusters`<br/>`GET /api/v1/graph/paths` | Bounded $k$-hop network, 1-hop expansion, Louvain clusters, multi-hop fund flows | Bearer JWT | `seed_account_id?`, `hops (1..3)`, `max_nodes (<=1500)`, `start_ts?`, `end_ts?`, `min_risk?` | `CanonicalGraphDTO` (`VISUALIZATION_ARCHITECTURE.md`) | NetworkX bounded BFS/Louvain/temporal path tracer |
| **Model Training** | `POST /api/v1/ml/experiments/train`<br/>`GET /api/v1/ml/experiments`<br/>`GET /api/v1/ml/experiments/{id}`<br/>`POST /api/v1/ml/models/{id}/activate` | Launch async EXP-01..05 training job; poll status; promote model version | Bearer JWT (rate-limited) | `{ dataset_id, algorithm, feature_tier, normal_sample_limit (<=100000), hyperparameters, random_seed }` | `202 Accepted { experiment_id, status }` | FastAPI background task runner; writes `ml_experiments` & `ml_models` |
| **Model Evaluation** | `GET /api/v1/ml/evaluations`<br/>`GET /api/v1/ml/evaluations/compare`<br/>`GET /api/v1/ml/evaluations/{model_id}/fp-analysis` | Retrieve PR curves, confusion matrix, P@K, latency, ablation comparison, FP slices | Bearer JWT | `model_ids[]`, `split_name` | `ModelComparisonDTO` | Frozen `ml_evaluations` + `human_reviews` |
| **Alerts** | `GET /api/v1/alerts`<br/>`PATCH /api/v1/alerts/{id}`<br/>`POST /api/v1/alerts/{id}/review`<br/>`POST /api/v1/alerts/{id}/escalate` | Filter triage queue; update status; record analyst verdict; escalate to Case | Bearer JWT | `{ status?, verdict?, rationale?, case_title? }` | `AlertDTO` / `InvestigationCaseDTO` | `alerts` + `human_reviews` + `audit_logs` |
| **Explainable AI** | `GET /api/v1/xai/transactions/{tx_id}`<br/>`POST /api/v1/xai/transactions/{tx_id}/shap`<br/>`POST /api/v1/xai/transactions/{tx_id}/narrative` | Return statistical deviations + perturbation sensitivity + graph context; compute async Kernel SHAP; optional Gemini narrative summary | Bearer JWT (rate-limited on `/shap` & `/narrative`) | `nsamples (50..200)` for `/shap` | `XAIExplanationDTO` (clearly separating statistical, model-specific, graph, and optional AI narrative sections) | Active `OneClassSVM`, `shap.kmeans`, DB cache, server-side Gemini client |
| **Cases** | `GET /api/v1/cases`<br/>`POST /api/v1/cases`<br/>`GET /api/v1/cases/{id}`<br/>`PATCH /api/v1/cases/{id}`<br/>`POST /api/v1/cases/{id}/notes` | Full persistent case lifecycle, notes, and timeline | Bearer JWT (owner/RLS scoped) | `{ title, priority, status?, description?, content_markdown? }` | `CaseDetailDTO` (with `audit_logs[]`) | `investigation_cases`, `case_notes`, `audit_logs` |
| **Evidence** | `POST /api/v1/cases/{id}/evidence`<br/>`GET /api/v1/cases/{id}/evidence/{ev_id}/url` | Attach tx/account/alert/graph snapshot or file; issue 60s signed Storage URL | Bearer JWT (case owner check) | Multipart file ($\le 10\text{ MB}$) or snapshot JSON | `CaseEvidenceDTO` / `{ signed_url, expires_in }` | Private `evidence` bucket + `case_evidence` |
| **Reports** | `POST /api/v1/cases/{id}/reports`<br/>`GET /api/v1/cases/{id}/reports/{rep_id}/download` | Generate persistent Markdown/JSON/print-HTML report & return signed URL | Bearer JWT (case owner check) | `{ format: "markdown" | "json" | "html_print" }` | `InvestigationReportDTO` + signed URL | Private `reports` bucket + `investigation_reports` |
| **Dashboard** | `GET /api/v1/dashboard/summary`<br/>`GET /api/v1/dashboard/trends` | Real SQL/model aggregations for KPIs, risk distributions, trends, top clusters | Bearer JWT | `dataset_id?`, `window_hours?` | `DashboardSummaryDTO` | Reconciled against PostgreSQL & `graph_snapshots` |

---

## 3. Non-Blocking Background Jobs & Idempotent Replay Design

- **Non-Blocking Async Jobs:** Dataset ingestion (`POST /datasets/upload`), ML training (`POST /ml/experiments/train`), on-demand Kernel SHAP (`POST /xai/.../shap`), and Historical Replay (`POST /replay/start`) immediately return `202 Accepted` with a persistent job/session ID (`ml_experiments` / `replay_sessions`) instead of blocking HTTP worker threads.
- **Checkpoint & Crash Recovery:** The replay engine processes chronological batches of 100–500 rows, persisting `current_row_index` atomically alongside `predictions` and `alerts` using `ON CONFLICT (dataset_id, tx_external_id) DO NOTHING` so restarting/resuming never creates duplicate predictions or alerts.
- **Explicit Labeling (`Section 13`):** Replay DTOs carry `environment_mode: "SIMULATED_HISTORICAL_REPLAY"` rendered visibly in the Monitor and Dashboard banners so judges and users always know data is simulated historical monitoring rather than live banking infrastructure.
