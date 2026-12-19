# FraudGraph AI

**FraudGraph AI — An Explainable Financial Fraud Detection and Graph-Based Investigation Platform**

Built for **Data Mining Tools and Techniques** using **One-Class Classification** (`sklearn.svm.OneClassSVM`), chronological causal behavioural profiling, **NetworkX** graph analytics, three-layer genuine Explainable AI (`Statistical`, `OCSVM Sensitivity + On-Demand KernelSHAP`, `Causal Graph`), synchronized **2D (`Cytoscape.js`)** and **3D (`Three.js` / `React Force Graph 3D`)** network investigation, **Next.js 16 + TypeScript + Tailwind CSS** under the **Midnight Navy & Cream** design system, **Python 3.13 FastAPI**, and **Supabase** (`PostgreSQL`, `Auth`, `Private Storage`, `Realtime`).

> **Deployment Notice:** Release-candidate verification, academic documentation, and competition preparation (Phases 1–10) are complete. Actual cloud deployment is explicitly **POSTPONED** until separately authorized (see [competition/deployment/FUTURE_DEPLOYMENT_GUIDE.md](competition/deployment/FUTURE_DEPLOYMENT_GUIDE.md)).

---

## Key Verified Capabilities & Scientific Results

- **Leakage-Free IBM AML Pipeline (`5,078,345` Rows):** Positional schema mapping, `(tx_timestamp, source_row_index)` causal sort, chronological `60% / 20% / 20%` splits, train-only USD FX normalization across `15` currencies, and `100,000`-row held-out operational PostgreSQL ingestion (`77,839` canonical `bank:account` nodes, `266.16 MiB` cloud footprint).
- **One-Class SVM Graph Ablation (150k Disjoint Untouched Holdout):** Adding behavioural & NetworkX graph features (`EXP-C`) improves ROC-AUC from **`0.56914`** (`EXP-A` Tx Baseline) to **`0.72037`** (`+0.15266` block-bootstrap lift, `95% CI [+0.10206, +0.20072]`) and **Precision@1000** from **`0.001`** to **`0.003`**, benchmarked candidly alongside `IsolationForest` (`0.79453` ROC-AUC) and `LocalOutlierFactor` (`0.75429` ROC-AUC).
- **Unified 3D WebGL & 2D Forensic Investigation:** Single canonical Graph DTO powering both Three.js (`30.8 FPS` SwiftShader) and Cytoscape (`60.2 FPS`) with `+1 Hop` expansion, Louvain communities (`27,935`), historical timeline cutoff scrubbing, and WebGL auto-fallback + Accessible Table view.
- **3-Layer XAI & Investigative Case Management:** Clear separation of Anomaly Score (`decision_function`), `0–100` Composite Risk Index, and `Calibrated Probability: N/A` (`null`), paired with human verification reviews, RLS-isolated case dossiers across `25` Supabase tables, immutable note revisions, audit timelines, and SHA-256 checksummed **ReportLab PDF** exports in private Storage.
- **Midnight Navy & Cream Enterprise UI (`#010736`, `#0D1C42`, `#22396F`, `#FCF1D0`):** Standardized `Outfit` / `Inter` / `JetBrains Mono` typography, `Midnight Intelligence` (Dark) & `Cream Intelligence` (Light) themes with a pinned `#0D1C42` sidebar, WCAG 2.2 AA contrast, and `0`-overlap / `0`-overflow responsiveness from `320px` to `1920px`.

## Repository Architecture

```text
FraudGraph-AI/
├── frontend/                   # Next.js 16.5.1 App Router, TypeScript, Tailwind CSS, Playwright & Lighthouse
├── backend/                    # Python 3.13 FastAPI (74 endpoints), One-Class SVM, NetworkX, XAI, ReportLab, Pytest
├── supabase/migrations/        # 3 versioned PostgreSQL migrations (25 RLS tables, 10 Realtime tables, 4 Private buckets)
├── scripts/                    # Dataset compilation, Phase 5 ML pipeline & Phase 9/10 verification scripts
├── docs/
│   ├── phase-01/ .. phase-10/  # Complete phase engineering, audit, security, performance & completion reports
│   └── design/                 # Midnight Navy & Cream brand spec, Master UI/UX refinement reports & before/after PNGs
└── competition/                # Academic DOCX/PDF report, 16:9 PPTX/PDF deck, diagrams, verified demo video & 52-Q&A bank
```

## Quick Local Run & Verification

1. Configure server/public environment variables in `.env` following `.env.example` (never expose `SUPABASE_SECRET_KEY`, `DATABASE_URL`, or `GEMINI_API_KEY`).
2. **Backend API:**
   ```powershell
   Set-Location backend
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
3. **Frontend Command Center:**
   ```powershell
   Set-Location frontend
   npm run build
   npx next start -p 3000 -H 127.0.0.1
   ```
4. **Automated Verification Suites:**
   - Backend Pytest (`25` unit, leakage, XAI, security & RLS tests): `Set-Location backend; .\.venv\Scripts\python.exe -m pytest tests -v`
   - Frontend TypeCheck, Lint & Playwright E2E/Responsive/Visual suite: `Set-Location frontend; npx tsc --noEmit; npx eslint src; npx playwright test`

> **Governance Reminder:** All FraudGraph AI model scores and alerts are probabilistic/geometric anomaly indicators intended solely to assist qualified human investigators—never autonomous determinations of guilt or criminal liability.
