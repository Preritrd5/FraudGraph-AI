# FraudGraph AI — Phase 6 Data Visualization Implementation Report

**Phase:** 6/10 — Premium Frontend & Page-by-Page Development  
**Primary Component:** `frontend/src/components/charts/PlotlyChart.tsx` (`80L`)

---

## 1. Scientific & Analytical Charts Architecture

`PlotlyChart.tsx` loads `react-plotly.js` cleanly via `next/dynamic(..., { ssr: false })` with responsive `ResizeObserver` / `useResizeHandler` sizing and theme-aware layout defaults synchronized with `Obsidian` (`#111C2E` surface, `#F1F5F9` text, `#26354B` grid) and `Arctic` (`#FFFFFF` surface, `#0F172A` text, `#CBD5E1` grid) CSS palettes.

Implemented charts strictly powered by verified FastAPI responses:
1. **Intelligence Dashboard (`/`):**
   - Chronological Risk & Flagged Transaction Volume Trend (`GET /api/v1/analytics/trends`).
   - Operational Risk Score Distribution Histogram (`GET /api/v1/analytics/risk-distribution`).
2. **Account Intelligence (`/accounts`):**
   - Historical Incoming vs Outgoing & Counterparty Volume Activity breakdown derived from the selected account profile and ledger history.
3. **Machine Learning Laboratory (`/ml-lab`):**
   - Precision-Recall Comparison Curves across all `5` persisted models (`EXP-A`, `EXP-B`, `EXP-C`, `Isolation Forest`, `LOF`), rendering the empirical PR arrays recorded during Phase 5 evaluation.
   - Mean `|SHAP|` Top Global Driver bar chart rendered from genuine `KernelExplainer` benchmark outputs in `ml_experiments_summary.json`.
   - Unseen Typology Detection Matrix across the `9` IBM AML pattern categories (`UNASSIGNED`, `GATHER-SCATTER`, `SCATTER-GATHER`, `STACK`, `FAN-OUT`, `FAN-IN`, `CYCLE`, `RANDOM`, `BIPARTITE`).
