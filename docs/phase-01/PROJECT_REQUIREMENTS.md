# FraudGraph AI — Project Requirements Specification

**Document ID:** `FG-DOC-01`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  
**Status:** Draft for Phase 1 Verification & User Approval  
**Project Title:** FraudGraph AI – An Explainable Financial Fraud Detection and Graph-Based Investigation Platform  

---

## 1. Executive Summary & Project Identity

**FraudGraph AI** is a full-stack, machine-learning-powered financial intelligence and investigation platform developed under the subject **Data Mining Tools and Techniques**. It applies **One-Class Classification** using **Scikit-learn** with **One-Class SVM** (`sklearn.svm.OneClassSVM`) as the finalized primary algorithm, combining anomaly detection, behavioural data mining, directed financial network analysis, genuine explainable AI (XAI), interactive 2D/3D graph investigation, comparative ML experimentation, and persistent human-assisted investigation workflows.

| Attribute | Specification |
|---|---|
| **Project Name** | FraudGraph AI |
| **Full Title** | FraudGraph AI – An Explainable Financial Fraud Detection and Graph-Based Investigation Platform |
| **Subject** | Data Mining Tools and Techniques |
| **Selected Topic** | One-Class Classification |
| **Prescribed Tool** | Scikit-learn |
| **Core ML Algorithm** | One-Class SVM (`sklearn.svm.OneClassSVM`) |
| **Domain** | FinTech, Financial Intelligence, and Fraud / Illicit Transaction Detection |
| **Project Type** | Full-stack ML-powered web application |
| **Development Environment** | Antigravity |
| **Primary Objective** | Deliver a technically advanced, visually exceptional, reproducible, and competition-ready platform |

> [!IMPORTANT]
> The core topic (**One-Class Classification**), prescribed tool (**Scikit-learn**), and primary algorithm (**One-Class SVM**) are finalized and immutable. Alternative projects or replacement of One-Class SVM as the core algorithm are out of scope.

---

## 2. Project Vision & Guiding Principles

FraudGraph AI must operate as a comprehensive **Financial Intelligence Command Center** rather than a simple binary transaction classifier. Its core design principles are:

1. **Investigative Decision Support, Not Automated Accusation:** All suspicious activity predictions, anomaly scores, and risk scores are investigative indicators requiring human review—never definitive proof of criminal or fraudulent activity.
2. **Score Semantics Integrity:** Raw model anomaly scores (e.g., signed distance to the One-Class SVM hyperplane), composite risk scores (0–100 operational triage scale), and calibrated fraud probabilities (when supervised calibration is applicable on validation data) are distinct mathematical quantities and must never be conflated.
3. **Genuine Analytical Graph Intelligence:** Graph analytics (NetworkX structural metrics, community detection, temporal snapshots, fund-flow topology) must feed real features into ML models and drive investigative insights rather than serving solely as decorative visuals.
4. **Authentic Explainable AI (XAI):** Explanations must combine deterministic statistical feature deviations with genuine model-specific contribution/sensitivity analysis (such as constrained `KernelExplainer` SHAP and local perturbation sensitivity). External LLMs must never be used as a substitute for ML explainability.
5. **Scientific & Empirical Rigor:** All ML comparisons (Transaction-only vs. Behaviour-enhanced vs. Graph-enhanced One-Class SVM; benchmarks against Isolation Forest and Local Outlier Factor) must enforce strict chronological splitting, zero target/temporal leakage, and unbiased reporting of both positive and negative results.
6. **Zero Fabrication & Zero Dummy Features:** Every metric, chart, alert, graph edge, and prediction surfaced in production UI views must originate from actual processed datasets, executed ML models, and persistent Supabase records.
7. **Enterprise Visual Excellence:** The UI must embody a bespoke **Financial Intelligence Command Center** aesthetic featuring **Obsidian Intelligence** (dark mode) and **Arctic Intelligence** (light mode), avoiding generic AI dashboard tropes.

---

## 3. Workspace & Environment Baseline (Observed in Phase 1)

Inspection of `c:\Users\Ananya\FraudGraph-AI` during Phase 1 established the following pre-implementation baseline:

- **Repository State:** Empty project directory containing only `.env` (999 bytes). No `.git` repository, application source code, `package.json`, `requirements.txt`, or virtual environment exists yet.
- **Local Runtime Tooling Observed:**
  - Python `3.13.6`
  - Node.js `v22.21.1`
  - npm `11.21.2`
- **Existing `.env` Variable Structure (Names & Presence Only — Values Protected):**
  - `NEXT_PUBLIC_SUPABASE_URL` (`SET`)
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`SET`)
  - `SUPABASE_PROJECT_ID` (`SET`)
  - `SUPABASE_SECRET_KEY` (`SET`, server-side only)
  - `DATABASE_URL` (`SET`, server-side only)
  - `GEMINI_API_KEY` (`SET`, server-side only — available for AI-powered investigative summarization/narrative features built on top of verified ML/case data; never used as a substitute for Scikit-learn fraud detection or genuine ML explainability per Module D)
  - `NEXT_PUBLIC_APP_URL` (`SET`)
  - `NEXT_PUBLIC_API_URL` (`SET`)

All existing environment variable names and values must be preserved without modification or credential exposure, and connectivity to Supabase, PostgreSQL, and Gemini API must be verified before implementing dependent features in Phase 4+.

---

## 4. High-Level Scope & Functional Modules

The platform encompasses nine cohesive functional modules (`FR-A` through `FR-I`), seven primary application pages (`PG-01` through `PG-07`), and three supporting screen groups (`PG-08` through `PG-10`):

| Module ID | Module Name | Core Responsibility |
|---|---|---|
| **Module A** | Fraud Detection Engine | Historical replay, simulated real-time monitoring, One-Class SVM scoring, unseen anomaly evaluation, account profiling, risk scoring, alerts, ATO indicators (with data-limitation disclosures) |
| **Module B** | Graph-Based Financial Intelligence | Directed transaction network construction, account relationship analysis, connected exploration, community/cluster discovery, graph feature extraction, temporal snapshots, graph-enhanced One-Class SVM |
| **Module C** | Advanced Interactive 2D & 3D Visualization | Synchronized 3D (Three.js / React Force Graph 3D) and 2D (Cytoscape.js) financial network graphs, mode switching, playback, filtering, focus mode, full-screen workspace, WebGL fallback |
| **Module D** | Explainable AI (XAI) | Anomaly score interpretation, statistical feature deviations vs. model-specific contributions, SHAP feasibility & sensitivity analysis, human verification, limitation transparency |
| **Module E** | Fraud Investigation Workspace | Account search & profiles, transaction history, connected-account/network exploration, persistent case creation/status/notes/evidence, human review, report export |
| **Module F** | Intelligence Dashboard | Live and historical operational KPIs, risk trends, cluster analytics, alert feeds, risk distributions, graph overview computed strictly from real data |
| **Module G** | Machine Learning Laboratory | Dataset upload & schema validation, preprocessing & quality diagnostics, One-Class SVM vs. Isolation Forest vs. LOF experiments, ablation studies, metrics, persistence & versioning |
| **Module H** | Authentication & Data Persistence | Supabase PostgreSQL, Auth, RLS, Storage, Realtime, persistent preferences, predictions, alerts, cases, model metadata, reports |
| **Module I** | Competition Demonstration | End-to-end reproducible competition showcase: replay, simulated activity, live inference, alerts, 2D/3D graph investigation, XAI, case workflow, ML results |

---

## 5. Primary & Supporting Application Pages

1. **Intelligence Dashboard (`PG-01`)** — Command center overview of monitored volumes, risk trends, active alerts, and graph cluster metrics.
2. **Transaction Monitor (`PG-02`)** — Historical transaction replay, simulated real-time stream controls, live One-Class SVM inference inspection, filtering, and human review queue.
3. **Graph Intelligence (`PG-03`)** — Synchronized 2D/3D interactive financial network explorer, community highlighting, fund-flow tracing, temporal timeline playback, and focus mode.
4. **Account Intelligence (`PG-04`)** — Deep-dive entity/account profile, behavioural baseline vs. current deviations, full dataset transaction ledger, ego-network summary, and ATO indicator status.
5. **Suspicious Activity Alerts (`PG-05`)** — Prioritized alert triage queue, severity/score breakdown, batch/single human verification, and one-click escalation into investigation cases.
6. **Fraud Investigation Workspace (`PG-06`)** — End-to-end case management, evidence attachment, investigator notes, chronological audit timeline, and persistent investigation report generation.
7. **Machine Learning Laboratory (`PG-07`)** — Dataset upload & schema checks, quality diagnostics, experiment runner (Baseline, Behaviour, Graph-Enhanced One-Class SVM + IF + LOF), PR curves, confusion matrices, Precision@K, latency, and model registry.
8. **Authentication Screens (`PG-08`)** — Sign in, registration/invitation handling (as configured), session recovery, and signed-out state via Supabase Auth.
9. **Account Settings & Preferences (`PG-09`)** — Theme preference (Obsidian/Arctic), reduced-motion/accessibility toggles, graph rendering quality preferences, and user profile session metadata.
10. **System-State Screens (`PG-10`)** — Graceful error boundaries, 404/403 states, backend/Supabase degraded-connectivity notices, empty-dataset onboarding states, and WebGL-unavailable 2D fallback notices.

---

## 6. Out-of-Scope & Strict Phase 1 Boundaries

- **Explicitly Excluded from System Design:**
  - Unnecessary administrative/super-admin user-management console (Module H).
  - Unnecessary browser `localStorage` as a substitute for persistent Supabase application data.
  - Mock backend services, hardcoded/fabricated ML metrics, or dummy UI widgets.
  - Use of external LLMs (e.g., Gemini API) as a substitute for mathematical/ML explainability.
  - Use of private/real consumer banking records (only public/synthetic datasets such as IBM AML-Data are permitted).
- **Explicitly Prohibited During Phase 1:**
  - Creating source code, initializing Next.js or FastAPI projects, installing npm/pip dependencies, running database migrations, downloading large datasets, training ML models, modifying `.env`, or starting Phase 2+.

---

## 7. Unresolved Constraints & Decisions Requiring User Approval

Because team size, hardware specifications, competition deadline, budget/Supabase tier, and deployment hosting targets are not yet specified, they are tracked as **unresolved constraints** rather than assumed. Refer to [PHASE_01_COMPLETION_REPORT.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-01/PHASE_01_COMPLETION_REPORT.md) Section 10 for the explicit list of Phase 2 readiness decisions requiring user approval.
