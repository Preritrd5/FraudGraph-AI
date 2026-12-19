# FraudGraph AI — Phase 5 ML & Graph API Documentation

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Base Prefix:** `/api/v1` (Verified `58` FastAPI HTTP routes registered on `backend/app/main.py`)  
**Authentication:** Bearer Supabase JWT on protected endpoints (`401 Unauthorized` without token)

---

## 1. Machine Learning & Inference Endpoints (`ml.py`, `inference.py`)

| Method | Route Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/ml/experiments` | List recorded experiment runs & hyperparameters |
| `GET` | `/api/v1/ml/experiments/compare` | Compare all `5` trained models with Val/Test metrics, PR curves & SHAP benchmarks |
| `POST` | `/api/v1/ml/experiments` | Queue asynchronous Scikit-learn training/evaluation job |
| `GET` | `/api/v1/ml/models` | List versioned model bundles in `ml_models` |
| `GET` | `/api/v1/ml/models/{model_id}/evaluations` | Retrieve validation/test/unseen evaluation rows & confusion matrices |
| `POST` | `/api/v1/ml/models/{model_id}/activate` | Promote a selected model version as active scorer |
| `POST` | `/api/v1/inference/transaction` | Real-time single-transaction scoring (`anomaly_score`, `risk_score`, `risk_tier`, statistical deviations) |
| `POST` | `/api/v1/inference/batch` | Batch dataset scoring endpoint |
| `GET` | `/api/v1/predictions/{transaction_id}/explain` | Retrieve statistical deviation attribution & Kernel SHAP explanation payload |

---

## 2. Graph Intelligence Endpoints (`graph.py`, `accounts.py`)

| Method | Route Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/graph/explore` | Bounded NetworkX k-hop canonical DTO subgraph (`nodes`, `edges`, `clusters`, `meta`) |
| `GET` | `/api/v1/graph/clusters` | Ranked suspicious network clusters from NetworkX community detection |
| `GET` | `/api/v1/graph/paths` | Temporal causal multi-hop path trace (`t_1 <= t_2 <= ... <= t_k`) |
| `POST` | `/api/v1/graph/snapshots/refresh` | Refresh materialized PageRank & community snapshots |
| `GET` | `/api/v1/accounts` | Search & paginate bank-scoped `financial_accounts` |
| `GET` | `/api/v1/accounts/{account_id}` | Retrieve canonical account profile & risk summary |
| `GET` | `/api/v1/accounts/{account_id}/transactions` | Account chronological ledger transfers |
| `GET` | `/api/v1/accounts/{account_id}/neighbors` | 1-hop incoming/outgoing neighbor subgraph (`CanonicalGraphDTO`) |

---

## 3. Transactions, Replay, Alerts & Analytics (`transactions.py`, `replay.py`, `alerts.py`, `analytics.py`, `cases.py`)

| Method | Route Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/transactions` | Paginated transactions joined with active prediction risk scores |
| `GET` | `/api/v1/transactions/{transaction_id}` | Full transaction metadata & anomaly score record |
| `GET` | `/api/v1/replay/sessions` | List historical replay sessions |
| `POST` | `/api/v1/replay/sessions` | Create a new replay session against loaded dataset |
| `GET` | `/api/v1/replay/sessions/{session_id}` | Retrieve replay progress & checkpoint |
| `POST` | `/api/v1/replay/sessions/{session_id}/{start\|pause\|resume\|stop\|reset}` | Control replay stream execution |
| `PATCH` | `/api/v1/replay/sessions/{session_id}/speed` | Update replay cadence multiplier |
| `GET` | `/api/v1/alerts` | List & filter `suspicious_alerts` by severity and status |
| `GET` | `/api/v1/alerts/{alert_id}` | Single alert inspection payload |
| `POST` | `/api/v1/alerts/{alert_id}/review` | Persist human analyst alert disposition (`confirmed`, `dismissed`, `escalated`) |
| `GET` | `/api/v1/analytics/summary` | Dashboard KPIs computed from PostgreSQL (`monitored`, `flagged`, `high_risk_accounts`) |
| `GET` | `/api/v1/analytics/trends` | Time-bucketed transaction & risk volume trend series |
| `GET` | `/api/v1/analytics/risk-distribution` | Histogram counts across risk score bands |
| `GET` | `/api/v1/analytics/clusters` | Cluster analytical summary for dashboard overview |
| `GET` | `/api/v1/cases` | List investigation cases foundation |
| `GET` | `/api/v1/cases/{case_id}` | Single case detail read foundation |
