# FraudGraph AI — Scientific & Engineering Reproducibility Guide

## 1. Environment & Locked Runtime

- **Backend Runtime:** Python `3.13.6`, dependencies pinned in [requirements.txt](file:///C:/Users/Ananya/FraudGraph-AI/backend/requirements.txt) (`scikit-learn==1.10.0`, `fastapi==0.168.1`, `starlette==1.10.0`, `networkx==3.7`, `pandas==3.1.2`, `numpy==2.5.5`, `shap==0.54.1`, `reportlab==5.1.3`).
- **Frontend Runtime:** Node.js `v22.21.1`, dependencies pinned in [package.json](file:///C:/Users/Ananya/FraudGraph-AI/frontend/package.json) + `package-lock.json` (`next@^16.5.1`, `react@^19.3.1`, `cytoscape@^3.35.1`, `react-force-graph-3d@^1.29.3`, `plotly.js@^4.3.1`).
- **Cloud Persistence:** Supabase PostgreSQL (`pg 17.12`), 3 idempotent migrations under `supabase/migrations/`.

## 2. Step-by-Step Verification & Reproduction Commands

1. **Parquet Feature Matrix Compilation & Integrity Verification:**
   Verify raw CSV checksum (`b19d39f515523373f991b689c07e11e7b0b95c17a2c27a87d91584ae16c5b040`) and execute `python backend/scripts/run_phase5_pipeline.py` (uses fixed `random_state=42` normal-only subsampling on `X_train[y_train == 0]`, writes `data/processed/hi_small_features.parquet`, `hi_small_manifest.json`, and `ml_experiments_summary.json`).
2. **Backend Regression & Security Suite:**
   ```powershell
   Set-Location c:\Users\Ananya\FraudGraph-AI\backend
   .\.venv\Scripts\python.exe -m pytest tests -v
   ```
   Covers unit leakage guards, NetworkX topology causality, 3-layer XAI integrity, ReportLab PDF checks, live Supabase RLS/Storage cross-user tests, and live REST API CRUD contracts.
3. **Holdout Audit & Reproducibility Seed Verification:**
   ```powershell
   Set-Location c:\Users\Ananya\FraudGraph-AI
   .\backend\.venv\Scripts\python.exe scripts\run_phase9_ml_audit.py
   ```
   Confirms `seed=42` (`1,192` SVs, ROC-AUC `0.7041`) and `seed=99` (`1,193` SVs, ROC-AUC `0.70651`) determinism + `.joblib` SHA-256 verification across all `5` persisted model artifacts (`one_class_svm`, `isolation_forest`, `lof`).
4. **Frontend Build & Full-Stack E2E / Visual Regression:**
   ```powershell
   Set-Location c:\Users\Ananya\FraudGraph-AI\frontend
   npx tsc --noEmit
   npx eslint src
   npm run build
   npx playwright test tests/e2e/phase10_regression_and_alignment.spec.ts
   ```
