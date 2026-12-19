# FraudGraph AI — Technical Feasibility Report

**Document ID:** `FG-DOC-04`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  

---

## 1. Executive Feasibility Verdict

The proposed FraudGraph AI technology stack is **technically feasible**, provided key architectural boundaries are enforced early to address four primary bottlenecks:
1. **`OneClassSVM` quadratic/cubic training scaling ($\mathcal{O}(n^2)\text{–}\mathcal{O}(n^3)$)** on multi-million-row datasets.
2. **SHAP `KernelExplainer` computational cost** on kernelized SVMs.
3. **Supabase Free-Tier resource ceilings** (500 MB PostgreSQL database, 50 MB max single file upload, 1 GB storage, 7-day inactivity pause) relative to the multi-million-row IBM AML dataset.
4. **Browser WebGL memory/FPS limits** when rendering large financial networks in 3D alongside Next.js App Router SSR constraints.

---

## 2. Baseline Technology Stack Compatibility Assessment

Local workspace verification confirmed **Python 3.13.6**, **Node.js v22.21.1**, and **npm 11.21.2** are installed.

| Layer | Proposed Technology | Compatibility & Risk Assessment |
|---|---|---|
| **Frontend** | Next.js (App Router) + TypeScript + Tailwind CSS | **Feasible.** Fully compatible with Node v22.21.1. Requires `'use client'` boundaries and `next/dynamic(..., { ssr: false })` for browser-only libraries (`react-force-graph-3d`, `three`, `plotly.js`, `cytoscape`). |
| **Backend** | Python FastAPI | **Feasible.** Pydantic v2, Starlette, and Uvicorn support standard CPython 3.13.6 natively. Must avoid experimental free-threaded `3.13t` builds due to C-extension wheel requirements in SciPy/scikit-learn. |
| **ML & Data** | Scikit-learn, Pandas, NumPy, Joblib | **Feasible.** Pre-built binary wheels exist for standard CPython 3.13. Strict version pinning required so serialized `.joblib` artifacts match serving runtime. |
| **Graph Analytics** | NetworkX | **Feasible.** Pure-Python package compatible with Python 3.13; however, memory/CPU scaling requires bounded subgraphs and sparse/vectorized pre-aggregation rather than loading 5M+ raw edges as unaggregated Python objects in request handlers. |
| **2D / 3D Graph Viz** | Cytoscape.js + Three.js + React Force Graph 3D | **Feasible with care.** `react-force-graph-3d` bundles `three` internally; installing a separate mismatched `three` version risks `instanceof THREE.Object3D` and WebGL failures. Pin/deduplicate `three` cleanly in Phase 3. |
| **Charts & UI** | Plotly, Motion, Radix UI, TanStack Table, TanStack Query, Lucide React | **Feasible.** Note `plotly.js` bundle size is large (~3+ MB unminified); mitigate via `plotly.js-basic-dist-min` or partial bundle + dynamic lazy loading so non-chart/3D pages still meet LCP $\le 2.5\text{s}$ and Lighthouse 90+. |
| **Database & Platform** | Supabase (PostgreSQL, Auth, Storage, Realtime) | **Feasible with bounded ingestion.** See Section 6 for verified service tier limits. |
| **Testing & Audit** | Pytest, Playwright, Lighthouse | **Feasible.** Standard CI/local verification suite; note headless Chromium WebGL testing requires GPU/SwiftShader flags documented in Phase 9. |

---

## 3. Machine Learning Technical Feasibility

### 3.1 One-Class SVM Scalability & Memory
- **Algorithmic Complexity:** Scikit-learn's `OneClassSVM` wraps `LIBSVM`. Training complexity scales empirically between $\mathcal{O}(n^2)$ and $\mathcal{O}(n^3)$ in sample count $n$, and memory grows with kernel cache and support vector count $N_{sv}$.
- **Implication for IBM AML (`HI-Small` ~5.08M rows):** Fitting kernelized `OneClassSVM` directly on several million normal training rows will exhaust RAM and stall for hours/days.
- **Feasible Engineering Strategy:**
  - Use a **bounded chronological normal-only training window** or **deterministic stratified/reservoir normal-sample budget** (e.g., $n \in [20{,}000, 100{,}000]$ benchmarked in Phase 2/5) for `OneClassSVM` with `cache_size` tuned (e.g., 1000–2000 MB).
  - Evaluate `Nystroem` / `RBFSampler` + `SGDOneClassSVM` as a documented scalability comparison experiment if needed, while preserving `sklearn.svm.OneClassSVM` as the required primary core algorithm.
- **Inference Performance:** Prediction complexity is $\mathcal{O}(N_{sv} \cdot D)$ per transaction. Keeping $\nu$ appropriately tuned and training sample count bounded yields sub-millisecond to few-millisecond single-sample inference, well within the $\le 50\text{ ms}$ target.

### 3.2 Class Imbalance, False Positives & Unseen Anomalies
- Illicit prevalence in IBM AML `HI-Small` is ~0.1% (~5.1K / ~5.08M). Even a 1% false-positive rate on 100,000 normal transactions creates 1,000 false alerts.
- **Mitigation:** Validation-based threshold calibration optimizing F1 / Precision@K rather than default `predict() == -1` ($\nu$-boundary) alone, plus explicit False-Positive Analysis in ML Lab (`FR-G14`).
- **Unseen Anomaly Evaluation:** Evaluated via temporal holdout and/or holding out specific laundering topology patterns from `*_Patterns.txt` so test-set anomalies reflect previously unseen behaviours.

### 3.3 Explainability & SHAP Feasibility
- **SHAP `KernelExplainer` Bottleneck:** `KernelExplainer` treats `OneClassSVM.decision_function` as a black box and calls it $N \times \text{nsamples}$ times. On unoptimized background sets and 30+ features, batch SHAP across a test set is computationally infeasible for interactive web requests.
- **Feasible Hybrid XAI Architecture:**
  1. **Always-On Statistical Feature Deviations ($\le 50\text{ ms}$):** Exact z-score / robust IQR deviations vs. account historical baseline and global normal population.
  2. **Model-Specific Local Perturbation Sensitivity:** Evaluates actual `OneClassSVM.decision_function` shift when each feature is perturbed to baseline/median ($\sim D$ forward passes, $< 50\text{ ms}$).
  3. **Constrained On-Demand SHAP `KernelExplainer`:** Uses `shap.kmeans(X_train_normal, K=20..50)` background summary, capped `nsamples` (e.g., 100–200), computed asynchronously on user request for a single flagged transaction and cached in PostgreSQL, with latency and approximation `nsamples` disclosed in UI (`FR-D08`).

---

## 4. Graph Analytics Technical Feasibility

- **Graph Construction Complexity:** Aggregating 5M raw transactions into `(source_account, target_account)` edges in Pandas/NumPy takes seconds, whereas constructing a 5M-edge `NetworkX.MultiDiGraph` in pure Python memory consumes several gigabytes of RAM.
- **Feasible Architecture:**
  1. Perform raw edge aggregation and rolling temporal window indexing using **vectorized Pandas / DuckDB or Parquet partitions** in the offline ML/ingestion pipeline.
  2. Build **weighted directed `DiGraph`** structures over active operational windows or account subgraphs in NetworkX.
  3. **Historical Graph Feature Computation:** Compute node/edge graph features strictly per chronological window ($t < T_{\text{tx}}$) using incremental updates or periodic chronological snapshots (e.g., hourly/daily causal windows) so future edges never leak into past predictions.
  4. **Bounded Exploration & Visualization:** Enforce server-side caps (`max_hops <= 3`, `max_nodes <= 500` default / `1,500` hard cap) on Graph Intelligence queries.

---

## 5. Frontend & UI/UX Technical Feasibility

- **Next.js + WebGL Integration:** `react-force-graph-3d` and `three` must be dynamically imported with `ssr: false` inside `'use client'` wrappers with explicit non-zero CSS container heights.
- **2D / 3D State Synchronization:** Store canonical graph data (`nodes`, `edges`, `selectedNodeId`, `selectedEdgeId`, `filters`, `timelineCursor`) in React/TanStack Query state above the renderer boundary so switching between `Cytoscape.js` (2D) and `react-force-graph-3d` (3D) triggers zero redundant backend fetches.
- **Mobile & Low-GPU Limitations:** Mobile WebGL drivers struggle with >300–500 3D nodes and particle effects. Detect `WebGL2RenderingContext` / GPU renderer capability on mount, reduce default particle density on small viewports, and automatically switch to 2D `Cytoscape.js` when WebGL fails or is disabled.
- **Memory Management:** Explicitly dispose Three.js geometries, materials, and Cytoscape instances on component unmount (`useEffect` cleanup) to prevent WebGL context exhaustion across route transitions.
- **Bundle Size & LCP:** Lazy-load 3D graph, 2D graph, and Plotly modules per route so Dashboard/Login/Alerts keep initial JS payloads lean.

---

## 6. Supabase & Backend Resource Feasibility

Verified Supabase official tier specifications (current as of documentation review):

| Resource | Supabase Free Tier | Supabase Pro Tier | Feasibility Impact on FraudGraph AI |
|---|---|---|---|
| **Database Size** | **500 MB** (pauses after 7 days idle) | **8 GB** ($0.125/GB overage; never pauses) | **Critical Constraint:** Full `HI-Small_Trans.csv` (5.08M rows, ~1.2–1.5 GB CSV + indexes) **exceeds 500 MB Free Tier**. Operational DB must store a curated/bounded operational window (e.g., 50k–250k transactions + account summaries + alerts/cases) while keeping full offline ML datasets in reproducible backend Parquet files or upgraded storage. |
| **File Storage** | **1 GB** total | **100 GB** total | Sufficient for `.joblib` models, exported reports, evidence files, and moderate uploaded datasets on Free Tier; full raw multi-hundred-MB dataset uploads require Pro Tier or backend local/chunked handling. |
| **Max Single File Upload** | **50 MB** | **Up to 5 GB** | Directly restricts browser-to-Supabase-Storage uploads of raw 476 MB+ CSVs on Free Tier. ML Lab dataset upload must enforce size limits matching the configured tier or stream/chunk directly to FastAPI for validated slice ingestion. |
| **Realtime Connections / Quota** | **200** concurrent, **2M** msgs/mo, 100 msgs/s | **500+** concurrent, **5M** msgs/mo, 500 msgs/s | **Feasible.** Historical replay / simulated monitoring must batch or throttle DB Realtime broadcasts (e.g., broadcasting only flagged alerts or 1–5 Hz UI summary ticks rather than 500 raw transaction rows/sec over Postgres Changes) to stay well within quota. |
| **Backups** | None | Daily (7-day retention) | Operational export/seed scripts required so demo state is reproducible on Free Tier. |

- **Connection Management:** FastAPI connecting via `DATABASE_URL` must use **Supabase connection pooling (Supavisor transaction/session pooler)** or bounded async pool sizes (`max_size <= 10`) to avoid exhausting Postgres connection limits.
- **Hosting & Resource Limits (Unverified Assumption):** Deployment target hardware (e.g., Render/Railway/Fly/VPS RAM & CPU for Python ML/NetworkX worker vs. Vercel for Next.js) is **not yet finalized**. Note that standard serverless functions (e.g., Vercel Python functions) cannot hold multi-hundred-MB `NetworkX` graphs or run long `OneClassSVM` training jobs; a **persistent containerized FastAPI service** is architecturally required.
