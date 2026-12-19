# FraudGraph AI — Phase 6 Page Implementation Report

**Phase:** 6/10 — Machine-Verified Production Build Across All 7 Primary Routes (`next build` Exit `0`)

---

## 1. Inventory of Implemented Application Pages

| # | Route | Source File | Line Count | Purpose & Real Backend Integration |
|---|---|---|---:|---|
| 1 | `/` | `frontend/src/app/page.tsx` | `567L` | **Intelligence Dashboard:** Real KPIs (`100k` slice monitored, flagged alerts, high-risk accounts), Plotly time-series risk volume trend & risk histogram (`GET /api/v1/analytics/*`), top network clusters, and live alert feed. |
| 2 | `/transactions` | `frontend/src/app/transactions/page.tsx` | `674L` | **Transaction Monitor:** Paginated ledger + anomaly scores, multi-facet filters (tier, format, search), replay session launcher/play/pause/resume/speed controls, real-time single-tx scoring drawer (`POST /api/v1/inference/transaction`), and detail inspector distinguishing anomaly score vs risk score vs non-probability framing. |
| 3 | `/graph` | `frontend/src/app/graph/page.tsx` + `GraphWorkspace.tsx` | `20L` + `843L` | **Graph Intelligence:** Shared 2D Cytoscape / 3D Three.js / Accessible Table investigation workbench (refined in Phase 7). |
| 4 | `/accounts` | `frontend/src/app/accounts/page.tsx` | `345L` | **Account Intelligence:** Canonical `bank:account` directory, risk profile, behavioural statistics, Plotly activity breakdown, connected counterparties, and chronological transaction ledger (`GET /api/v1/accounts*`). |
| 5 | `/alerts` | `frontend/src/app/alerts/page.tsx` | `268L` | **Suspicious Activity Alerts:** Live filtered triage queue (`open`, `in_review`, `confirmed`, `dismissed`, `escalated`) wired directly to `POST /api/v1/alerts/{id}/review` and deep links into `/graph?seed=...`. |
| 6 | `/investigations` | `frontend/src/app/investigations/page.tsx` | `155L` | **Fraud Investigation Workspace (Foundation):** Reads live `investigation_cases` from FastAPI (`GET /api/v1/cases`), renders clean empty/summary states, and explicitly scopes interactive case creation, evidence attachment, and report export to **Phase 8**. |
| 7 | `/ml-lab` | `frontend/src/app/ml-lab/page.tsx` | `469L` | **Machine Learning Laboratory:** Dataset quality audit (`GET /api/v1/datasets/{id}/quality`), 5-model comparative metrics table (OCSVM Tier 1/2/3 vs Isolation Forest vs LOF), Plotly Precision-Recall curves, unseen typology recall matrix, Kernel SHAP benchmark breakdown, active model promotion (`POST /api/v1/ml/models/{id}/activate`), and experiment training launcher. |

Supporting verified routes: `/settings` (`378L`), `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/auth/unauthorized`, `/dev-viz-test`.
