# FraudGraph AI — Experiment Reproducibility Guide

**Document ID:** `FG-P9-07`  
**Phase:** Phase 9/10

---

## 1. Two-Seed Determinism Audit (`N = 10,000`, `tier3_graph`)

Executed live via `scripts/run_phase9_ml_audit.py` using identical causal Parquet slices:

| Random Seed | Fit Runtime (sec) | Support Vectors (`n_sv`) | Untouched Test AP | Untouched Test ROC-AUC |
|---|---|---|---|---|
| **Seed `42`** | `1.115` | `1,192` | `0.00214` | `0.70410` |
| **Seed `99`** | `1.027` | `1,193` | `0.00214` | `0.70651` |

AP matches to `0.00000` variance across independent seeds; ROC-AUC varies within `0.00241` solely due to stratified normal subsample selection.

## 2. Exact Reproducibility Instructions

1. **Environment:** Python `3.13.6` (`backend/.venv`) with pinned `backend/requirements.txt`; Supabase credentials configured in `.env` (untouched).
2. **Parquet Feature Matrix:** `data/processed/hi_small_features.parquet` (`5,078,345` rows sorted strictly by `(tx_timestamp, source_row_index)` -> `causal_index`).
3. **SHA-256 Integrity:** Every `.joblib` artifact persisted in Supabase `ml_models` and Storage bucket `models` carries an immutable SHA-256 checksum verified on `model_registry.load_model_by_id(...)`. All `5` production bundles (`one_class_svm-tier1_tx`, `tier2_behaviour`, `tier3_graph`, `isolation_forest-tier3_graph`, `lof-tier3_graph`) returned `sha256_verified: true`.
4. **Verification Commands:**
   ```powershell
   $env:PYTHONPATH='backend'; .\backend\.venv\Scripts\pytest.exe backend/tests/test_ml_and_leakage.py backend/tests/test_graph_engine.py -v
   .\backend\.venv\Scripts\python.exe scripts\run_phase9_ml_audit.py
   ```
