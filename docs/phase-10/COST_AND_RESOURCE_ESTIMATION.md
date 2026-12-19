# FraudGraph AI — Hosting Cost & Resource Capacity Estimation

**Document ID:** `FG-P10-05`

---

## 1. Empirically Measured Local Resource Baseline

| Resource Dimension | Observed Measurement | Source Artifact |
|---|---|---|
| **Offline Compiled Feature Parquet** | `487.2 MB` (`5,078,345` rows, `HI-Small`) | [hi_small_manifest.json](file:///C:/Users/Ananya/FraudGraph-AI/data/processed/hi_small_manifest.json) |
| **PostgreSQL Database Footprint** | `266.16 MiB` (`100,000` operational txs, `77,839` accounts, `100k` predictions, `10,454` alerts across `25` tables) | [ml_experiments_summary.json](file:///C:/Users/Ananya/FraudGraph-AI/data/processed/ml_experiments_summary.json) |
| **Model Artifact Sizes** | `EXP-A`: `15.1 KB` · `EXP-B`: `73.4 KB` · `EXP-C`: `221.5 KB` · `IF`: `1.27 MB` · `LOF`: `2.64 MB` | `ml_experiments_summary.json` |
| **One-Class SVM Fit RAM (N=25k..49.9k)** | `20.45 MiB` (`N=25,000`, `758` SVs) up to `40.86 MiB` (`N=49,999`, `1,510` SVs) | [scalability_benchmark.json](file:///C:/Users/Ananya/FraudGraph-AI/data/processed/scalability_benchmark.json) |
| **Client Browser JS Heap (3D/2D WebGL)** | `45.2 MB`–`77.63 MB` steady state across 3x 3D/2D transitions (`0.00 MB` growth) | `lighthouse_and_webgl_benchmarks.json` |

## 2. Cloud Hosting Monthly Cost Scenarios *(Actual Deployment Postponed)*

| Scenario | Frontend | Backend API & ML Worker | Supabase Data Tier | Est. Monthly Total |
|---|---|---|---|---|
| **Local Demo / Evaluation** | Local Next.js (`$0`) | Local FastAPI (`$0`) | Supabase Free (`$0` within `500 MB`) | **`$0/mo`** |
| **Staging / Competition Live Link** | Vercel Pro (`$20/mo`) | Render Standard (`2 GB`, `$25/mo`) | Supabase Pro (`8 GB`, `$25/mo`) | **`$70/mo`** |
| **Enterprise Pilot (`5x` Concurrent Analysts + Retraining)** | Vercel Pro (`$20/mo`) | Render Pro (`4 GB`, `$85/mo`) | Supabase Pro (`$25/mo`) | **`$130/mo`** |
