# FraudGraph AI — 10-Phase Development Roadmap

**Document ID:** `FG-DOC-11`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  

---

## Governance Rules

1. The official **10-phase structure** below is preserved verbatim without adding, removing, or reordering phases.
2. **Gate Rule:** No subsequent phase may begin until the current phase's deliverables, testing requirements, and completion criteria are verified and explicitly approved by the user.
3. Complex phases may define internal checkpoints (e.g., 5A/5B, 6A/6B) while remaining within their assigned official phase.

---

## Roadmap Overview

| Phase | Official Title | Primary Focus |
|---|---|---|
| **Phase 1** | Requirement Analysis, Feasibility & Scope Finalization | Planning documentation, feasibility, risk register, traceability *(Current)* |
| **Phase 2** | Dataset Research & System Architecture | IBM AML inspection, EDA, schema/FX/sampling design, API & DB architecture |
| **Phase 3** | Premium UI/UX Blueprint & Project Initialization | Design tokens (Obsidian/Arctic), wireframes, Git/Next.js/FastAPI scaffolding |
| **Phase 4** | Supabase Integration & Backend Infrastructure | PostgreSQL migrations, RLS, Auth, Storage, Realtime, FastAPI core & security |
| **Phase 5** | Machine Learning & Graph Intelligence Engine | Causal feature engineering, NetworkX analytics, EXP-01..05 training & benchmarks |
| **Phase 6** | Premium Frontend & Page-by-Page Development | Core UI shell + Dashboard, Monitor, Alerts, Account Profile, ML Lab, Auth/Settings |
| **Phase 7** | Advanced 2D/3D Visualization & Experience Refinement | Synchronized 3D (`react-force-graph-3d`) & 2D (`Cytoscape.js`), timeline, fallback |
| **Phase 8** | Explainable AI & Fraud Investigation Workspace | Statistical + sensitivity + SHAP XAI, Case Workspace, notes, evidence, reports |
| **Phase 9** | System Integration, Benchmarking & Quality Assurance | E2E Playwright, Pytest suite, RLS/security audit, Lighthouse & FPS benchmarks |
| **Phase 10** | Deployment & Competition Preparation | Production deployment, Competition Demo validation, report, slides, Q&A prep |

---

## Phase-by-Phase Specifications

### Phase 1 — Requirement Analysis, Feasibility & Scope Finalization
- **Objectives:** Inspect workspace/env safely, assess dataset and technical feasibility, document all functional/non-functional/security/UI-UX/ML requirements, establish traceability and risk register.
- **Tasks:** Workspace & `.env` key-name inspection; IBM AML & Supabase limit verification; author 12 planning docs in `docs/phase-01/`.
- **Features Covered:** Full scope definition across `FR-A`..`FR-I`, `PG-01`..`PG-10`, `NFR-01`..`NFR-20`, `UX-01`..`UX-20`, `SEC-01`..`SEC-17`, `MLR-01`..`MLR-12`.
- **Dependencies:** User project brief, existing `.env` configuration.
- **Deliverables:** All 12 markdown documents inside `docs/phase-01/`.
- **Testing Requirements:** Manual completeness & consistency verification against Phase 1 checklist (zero code/deps/migrations created).
- **Completion Criteria:** 24/24 Phase 1 verification checklist items passed and approved by user.
- **Phase-Specific Risks:** Scope ambiguity (`RSK-01`), unverified hosting/Supabase tier constraints (`RSK-09`, `RSK-15`).

### Phase 2 — Dataset Research & System Architecture
- **Objectives:** Download and profile IBM AML-Data (`HI-Small`), finalize operational DB slicing vs. offline ML storage, finalize FX normalization, design PostgreSQL ERD, Graph DTOs, and FastAPI/Next.js system architecture.
- **Tasks:** Download/inspect `HI-Small_Trans.csv` & `HI-Small_Patterns.txt`; perform leakage-free EDA; design chronological train/val/test split timestamps; specify exact SQL schema, RLS model, API OpenAPI contracts, and deployment topology.
- **Features Covered:** Architectural blueprints for `FR-A`..`FR-H`, dataset validation schemas (`FR-G01`).
- **Dependencies:** Phase 1 approval; Kaggle/GitHub dataset access; local disk space (~2 GB).
- **Deliverables:** `DATASET_EDA_REPORT.md`, `SYSTEM_ARCHITECTURE.md`, `DATABASE_SCHEMA_DESIGN.md`, `API_CONTRACT_SPEC.md`, `PHASE_02_COMPLETION_REPORT.md`.
- **Testing Requirements:** Schema verification & EDA sanity checks on dataset sample.
- **Completion Criteria:** Split boundaries, FX strategy, operational DB row budget ($\le$ Supabase tier limit), and API contracts approved.
- **Phase-Specific Risks:** Memory spikes on raw CSV inspection (`RSK-03`), FX ambiguity (`RSK-05`), DB budget underestimation (`RSK-09`).

### Phase 3 — Premium UI/UX Blueprint & Project Initialization
- **Objectives:** Finalize Obsidian Intelligence & Arctic Intelligence design tokens, component hierarchy, page wireframes, and initialize clean Next.js + FastAPI + Git repository scaffolds with pinned dependencies.
- **Tasks:** Initialize `.gitignore` (protecting `.env`), Git repo, `frontend/` (Next.js App Router + TS + Tailwind + Radix + TanStack + Plotly + Cytoscape + `react-force-graph-3d` + Motion + Lucide), `backend/` (Python 3.13 venv + FastAPI + Scikit-learn + NetworkX + Pandas + Joblib + SHAP + Pytest); create `.env.example`; verify design system preview/tokens.
- **Features Covered:** Visual foundation for `UX-01`..`UX-20`, `PG-01`..`PG-10`.
- **Dependencies:** Phase 2 approval; compatible `three` / `react-force-graph-3d` version alignment.
- **Deliverables:** Design system blueprint docs, initialized `frontend/` and `backend/` skeletons, pinned lockfiles, passing smoke builds.
- **Testing Requirements:** `next build` TypeScript check, FastAPI `/health` Pytest check, zero secret exposure in Git staging.
- **Completion Criteria:** Clean dev servers boot with pinned dependencies and finalized UI/UX blueprint.
- **Phase-Specific Risks:** `three` version mismatch (`RSK-12`), oversized initial JS bundle (`RSK-04`).

### Phase 4 — Supabase Integration & Backend Infrastructure
- **Objectives:** Implement Supabase PostgreSQL schema, RLS policies, Auth integration, Storage buckets, Realtime channels, and FastAPI core API + JWT authorization + ingestion pipeline.
- **Tasks:** Apply versioned SQL migrations; enable RLS on all tables; configure private Storage buckets (`datasets`, `models`, `evidence`, `reports`); implement Next.js `@supabase/ssr` auth middleware & FastAPI JWT middleware; build core CRUD, preference, alert, and dataset ingestion endpoints.
- **Features Covered:** `FR-H01`..`FR-H16`, `FR-A08`, `FR-E01`, `FR-E06`, `SEC-01`..`SEC-16`.
- **Dependencies:** Phase 3 approval; Supabase project connectivity (`DATABASE_URL`, keys).
- **Deliverables:** Versioned migrations, RLS verification suite, FastAPI core infrastructure, authenticated Next.js auth flow (`PG-08`).
- **Testing Requirements:** Pytest API validation tests, automated RLS isolation tests (positive & negative cross-user/anon tests), DB storage size check.
- **Completion Criteria:** Auth, RLS, Storage signed URLs, Realtime, and DB persistence verified end-to-end.
- **Phase-Specific Risks:** RLS misconfiguration (`RSK-10`), Supabase connection pool exhaustion or 500 MB DB overflow (`RSK-09`).

### Phase 5 — Machine Learning & Graph Intelligence Engine
- **Objectives:** Implement leakage-free feature engineering (Transaction, Behaviour, Historical NetworkX Graph), run `EXP-01`..`EXP-05` experiments, evaluate SHAP feasibility, build replay/live scoring engine, and persist versioned models.
- **Tasks:**
  - *Checkpoint 5A:* Causal behavioural profiler & historical NetworkX graph feature extractor + anti-leakage unit tests.
  - *Checkpoint 5B:* `OneClassSVM` (`EXP-01..03`), `IsolationForest` (`EXP-04`), `LOF` (`EXP-05`) training pipelines, validation threshold tuning, PR-AUC/Precision@K/latency benchmarking, Joblib + Supabase Storage versioning.
  - *Checkpoint 5C:* Historical replay engine, account/transaction risk scoring (`FR-A11` separation), ATO behavioural-shift proxy detector, and constrained SHAP `KernelExplainer` benchmark.
- **Features Covered:** `FR-A01`..`FR-A11`, `FR-B01`..`FR-B11`, `FR-D03`, `FR-D06`..`FR-D08`, `FR-G01`..`FR-G20`, `MLR-01`..`MLR-12`.
- **Dependencies:** Phase 4 backend & Storage; Phase 2 dataset & split spec.
- **Deliverables:** Modular `ml/` & `graph/` Python packages, persisted experiment benchmark results, trained `.joblib` artifacts in Registry, replay/scoring endpoints.
- **Testing Requirements:** Strict Pytest suite for temporal/target leakage, metric correctness, `OneClassSVM` inference latency, and schema upload validation.
- **Completion Criteria:** All 5 experiments reproducible on identical frozen `X_test`; active model scores live & replayed transactions accurately.
- **Phase-Specific Risks:** `OneClassSVM` runtime scaling (`RSK-02`), data leakage (`RSK-06`), high FP rate (`RSK-08`).

### Phase 6 — Premium Frontend & Page-by-Page Development
- **Objectives:** Build the enterprise Financial Intelligence Command Center shell and implement core data-driven pages (`PG-01`, `PG-02`, `PG-04`, `PG-05`, `PG-07`, `PG-08`, `PG-09`, `PG-10`) wired to live FastAPI/Supabase APIs.
- **Tasks:** Implement Obsidian/Arctic theme engine synced to Supabase preferences; build Intelligence Dashboard (`PG-01`) with Plotly + Realtime alerts; Transaction Monitor (`PG-02`) with replay controls & TanStack Table; Account Intelligence (`PG-04`); Suspicious Activity Alerts (`PG-05`); ML Laboratory (`PG-07`) with experiment runner & PR curve comparisons; Auth, Settings, and System-State screens.
- **Features Covered:** `FR-F01`..`FR-F11`, `FR-A01`..`FR-A11` UI, `FR-E01`..`FR-E04`, `FR-E11`, `FR-G01`..`FR-G20` UI, `UX-01`..`UX-20`.
- **Dependencies:** Phase 4 & Phase 5 APIs and ML outputs.
- **Deliverables:** Working, responsive, theme-consistent Next.js pages backed 100% by real API/DB data.
- **Testing Requirements:** Component & Playwright integration tests per page, responsive viewport checks, accessibility (`axe-core`) checks.
- **Completion Criteria:** All non-3D/XAI-deep-dive pages functional with zero dummy data, zero console errors, and dual-theme parity.
- **Phase-Specific Risks:** Plotly bundle bloat affecting LCP (`RSK-12`), frontend-backend DTO mismatches (`RSK-11`).

### Phase 7 — Advanced 2D/3D Visualization & Experience Refinement
- **Objectives:** Implement Graph Intelligence (`PG-03`) with synchronized 3D (`react-force-graph-3d`) and 2D (`Cytoscape.js`) network visualization, temporal playback, progressive loading, and WebGL fallback.
- **Tasks:** Build canonical Graph DTO state manager; implement Three.js 3D force graph with orbit/fly-to controls, directional particles, dynamic node sizing, cluster highlighting, focus mode, and full-screen workspace; implement Cytoscape.js 2D twin; implement timeline scrubber & progressive $k$-hop expansion; implement WebGL detector + automatic 2D fallback; refine micro-interactions & reduced-motion support.
- **Features Covered:** `FR-C01`..`FR-C20`, `FR-B03`..`FR-B05`, `FR-B07`, `FR-B08`, `FR-B10`, `FR-E05`.
- **Dependencies:** Phase 5 Graph APIs; Phase 6 app shell.
- **Deliverables:** Full `PG-03` Graph Intelligence workspace with synchronized 2D/3D modes and fallback.
- **Testing Requirements:** Playwright tests for 2D $\leftrightarrow$ 3D switching, node/edge selection, filtering, WebGL-disabled fallback, and FPS profiling at 100/500/1,500 nodes.
- **Completion Criteria:** Smooth 30–60 FPS 3D rendering on supported hardware, instant 2D parity, zero memory leaks on unmount.
- **Phase-Specific Risks:** WebGL frame drops (`RSK-04`), mobile GPU fallback issues (`RSK-13`), Three.js SSR/dispose bugs (`RSK-12`).

### Phase 8 — Explainable AI & Fraud Investigation Workspace
- **Objectives:** Deliver genuine ML explainability UI/workflows and the complete persistent Fraud Investigation Workspace (`PG-06`).
- **Tasks:** Implement XAI inspection drawer/panel (score margin interpreter, statistical feature deviations, normal vs. abnormal charts, local `OneClassSVM` perturbation sensitivity, on-demand Kernel SHAP with latency/sample metadata, boundary uncertainty review, model limitation & ATO-proxy disclosures); build 3-pane Case Workspace (`PG-06`) with case lifecycle, evidence attachments, sanitized notes, immutable audit timeline, and Storage-backed investigation report export.
- **Features Covered:** `FR-D01`..`FR-D11`, `FR-E06`..`FR-E13`, `FR-A09` disclosures.
- **Dependencies:** Phase 5 XAI engine; Phase 6/7 Transaction Monitor, Alerts, Account, and Graph deep links.
- **Deliverables:** Complete XAI Inspector and Fraud Investigation Workspace (`PG-06`) with downloadable reports.
- **Testing Requirements:** Pytest XAI accuracy & SHAP timeout tests; XSS sanitization tests on notes/reports; Playwright full investigation workflow E2E test.
- **Completion Criteria:** End-to-end Alert $\rightarrow$ XAI $\rightarrow$ Graph $\rightarrow$ Case $\rightarrow$ Report workflow passes with full Supabase persistence.
- **Phase-Specific Risks:** Slow on-demand SHAP blocking UI (`RSK-02`), stored XSS in notes/exports (`RSK-14`).

### Phase 9 — System Integration, Benchmarking & Quality Assurance
- **Objectives:** Execute exhaustive end-to-end verification, performance benchmarking, security/RLS auditing, accessibility certification, and defect remediation across the entire platform.
- **Tasks:** Run full Pytest backend/ML/security suite; run full Playwright E2E matrix across viewports & both themes; execute Lighthouse Performance (target 90+ non-3D) and Accessibility (target 95+, WCAG 2.2 AA) audits; benchmark WebGL 3D FPS, LCP, CLS, INP, and ML inference/API latencies under documented hardware; run `npm audit` & `pip-audit`; reconcile every dashboard/ML metric against DB ground truth.
- **Features Covered:** `NFR-01`..`NFR-20`, `SEC-01`..`SEC-17`, `FR-F11`, `FR-G20`.
- **Dependencies:** Phases 4–8 complete.
- **Deliverables:** `BENCHMARK_REPORT.md`, `QA_SECURITY_AUDIT.md`, `PHASE_09_COMPLETION_REPORT.md` containing actual observed test outputs.
- **Testing Requirements:** Zero console errors, zero horizontal overflow, zero broken routes, 100% functional controls, verified RLS isolation.
- **Completion Criteria:** All `NFR` quality gates evaluated and signed off with documented hardware/test conditions.
- **Phase-Specific Risks:** Performance regressions on low-spec hardware (`RSK-04`), latent RLS or dependency CVE findings (`RSK-10`, `RSK-14`).

### Phase 10 — Deployment & Competition Preparation
- **Objectives:** Deploy the production application, verify live demo stability, and produce all competition deliverables (`CMP-01`..`CMP-17`) grounded strictly in verified Phase 5 & Phase 9 empirical results.
- **Tasks:** Deploy Next.js frontend and containerized FastAPI/ML backend connected to Supabase; verify production HTTPS, CORS, Realtime, and cold-start/pre-warming behaviour; run live competition dry-runs (`FR-I01`..`FR-I09`); author competition report, abstract, literature survey, methodology, experimental comparisons, limitations, presentation deck, pitch script, and judges' Q&A brief.
- **Features Covered:** `FR-I01`..`FR-I09`, Competition Readiness Deliverables (`CMP-01`..`CMP-17`).
- **Dependencies:** Phase 9 QA sign-off; finalized hosting targets.
- **Deliverables:** Live deployed URLs, verified demo playbook, complete competition submission package (`CMP-01`..`CMP-17`).
- **Testing Requirements:** Production smoke Playwright & Lighthouse verification + timed end-to-end rehearsal of live demonstration.
- **Completion Criteria:** Production environment stable, reproducible demo verified, and all competition documentation complete.
- **Phase-Specific Risks:** Hosting resource ceilings (`RSK-15`), live demo connectivity/freezing (`RSK-16`).

---

## 3. Competition Readiness Deliverables Plan (`CMP-01` – `CMP-17`)

To be authored in **Phase 10** using verified empirical results from Phases 2, 5, and 9:
- `CMP-01`: Professional Project Abstract
- `CMP-02`: Problem Statement
- `CMP-03`: Project Objectives
- `CMP-04`: Literature Survey (One-Class Classification, SVM anomaly detection, AML graph mining, XAI)
- `CMP-05`: Research Methodology (Anti-leakage chronological splits, feature tiers)
- `CMP-06`: System Architecture & Data Pipeline Diagrams
- `CMP-07`: Data Mining Concepts & Preprocessing Narrative
- `CMP-08`: One-Class SVM Mathematical & Algorithmic Explanation
- `CMP-09`: Graph Analytics Methodology (NetworkX centrality, communities, causal snapshots)
- `CMP-10`: Verified Experimental Results (EXP-01..EXP-05 metrics, PR curves, Precision@K)
- `CMP-11`: Unbiased Model Comparison & Ablation Analysis
- `CMP-12`: Project Limitations & Honest Scope Boundaries (AML vs. general fraud, ATO proxy, synthetic data)
- `CMP-13`: Formal Competition Project Report
- `CMP-14`: Presentation Slide Deck Structure & Visuals
- `CMP-15`: Live Demonstration Script & Fallback Checklists (`FR-I01`..`FR-I09`)
- `CMP-16`: Executive Competition Pitch (2-min & 5-min variants)
- `CMP-17`: Expected Judges' Questions & Evidence-Backed Answers
