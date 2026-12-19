# FraudGraph AI — Phase 5 Test Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Verification Policy:** Recorded strictly from actual executed commands during Phase 5; deferred live integration tests are explicitly labeled **DEFERRED PENDING TESTING PHASE** per user directive.

---

## 1. Executed & Passed Offline Verification

### A. Causal Feature Leakage & Graph Unit Tests (`pytest`)
- **Command:** `pytest backend/tests/test_ml_and_leakage.py backend/tests/test_graph_engine.py -q`
- **Observed Result:** **`7 passed in 11.96s`**
- **Verified Coverage:**
  - Zero future leakage in rolling `1h`/`24h`/`7d` windows, Welford z-scores, and causal PageRank/community snapshots.
  - Chronological tie-breaking determinism on equal timestamps.
  - NetworkX `MultiDiGraph` k-hop neighborhood truncation bounds (`max_nodes`, `truncated` meta flag), cluster aggregation, and monotonic timestamp enforcement in temporal path tracing.

### B. Full End-to-End Scientific & Supabase Execution (`scripts/run_phase5_pipeline.py`)
- **Command:** `.\\backend\\.venv\\Scripts\\python.exe scripts/run_phase5_pipeline.py`
- **Observed Result:** **`Command exited with code 0`**
- **Verified Artifacts Produced:**
  - `data/processed/hi_small_features.parquet` (`487,199,517` B, `5,078,345` rows).
  - `data/processed/scalability_benchmark.json` (`5k`..`49,999` samples).
  - `data/processed/ml_experiments_summary.json` (all `5` models evaluated on Validation + Locked Test + `9` Typology slices + SHAP benchmarks).
  - Live Supabase PostgreSQL persistence (`266.16 MiB` total DB footprint) & Supabase Storage `.joblib` artifact checksum uploads (`5` bundles).

### C. FastAPI Application Route Verification
- **Command:** Verified live import of `app.main.app` registering all `58` API routes across health, auth, datasets, storage, jobs, replay, ML, inference, transactions, accounts, graph, alerts, analytics, and cases.

---

## 2. Deferred / Pending Runtime Integration Checks

Per the user's explicit scheduling instruction (*"No testing now, first complete all phases later will see about testing"*), the following live test suite remains authored on disk and **unexecuted**:
- `backend/tests/test_replay_and_apis.py`: Live authenticated HTTP integration verification against running FastAPI + Supabase (`replay` lifecycle endpoints, `/api/v1/ml/*`, `/api/v1/graph/*`, `/api/v1/analytics/*`, `/api/v1/alerts/*`).
- **Status:** `DEFERRED — PENDING FINAL TESTING PHASE` (must be executed cleanly before final competition sign-off).
