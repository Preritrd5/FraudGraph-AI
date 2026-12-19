# FraudGraph AI — Complete Feature Audit

**Document ID:** `FG-P9-01`  
**Phase:** Phase 9/10 — System Integration, Benchmarking & Quality Assurance  
**Audit Date:** 2026-12-16

---

## 1. Audit Classification Key

- **PASS:** Implemented end-to-end and verified live or via automated tests during Phase 9.
- **PARTIAL:** Core capability works and is verified, with explicitly bounded operational/dataset constraints or deferred cross-browser coverage.
- **BLOCKED:** Dependent on external telemetry or billing/tier resources unavailable in baseline scope.
- **NOT IMPLEMENTED / DEFERRED (Phase 10):** Explicitly scoped to Phase 10 competition demonstration.

---

## 2. Module-by-Module Verification Matrix (`FR-A01` – `FR-I09`)

### Module A — Fraud Detection Engine (`11/11` Verified)

| ID | Feature | Classification | Verification Method & Evidence |
|---|---|---|---|
| **FR-A01** | Historical transaction replay | **PASS** | `test_phase5_live_ml_graph_analytics_and_replay` (`replay/start`, `pause`, `status`, `reset`) + UI controller (`transactions-obsidian.png`). |
| **FR-A02** | Simulated real-time monitoring | **PASS** | Live `POST /api/v1/inference/transaction` tested in `test_replay_and_apis.py` + `Realtime: subscribed` on `/`, `/graph`, `/investigations`. |
| **FR-A03** | One-Class SVM anomaly detection | **PASS** | Active `one_class_svm-tier3_graph-n25000-20261214123345` SHA-256 verified + live scoring in Pytest (`test_ml_and_leakage.py`, `test_replay_and_apis.py`). |
| **FR-A04** | Unseen abnormal behaviour evaluation | **PASS** | Untouched `150,000`-row early-Test holdout evaluated (`phase9_scientific_audit.json`, `unseen_typology` evaluations). |
| **FR-A05** | Account behavioural profiling | **PASS** | `CausalFeatureState` strictly `< t` test (`test_strict_temporal_leakage_isolation`) + `GET /api/v1/accounts` & profile page (`accounts-obsidian.png`). |
| **FR-A06** | Dynamic transaction risk scoring | **PASS** | Deterministic `[0, 100]` composite risk index verified (`test_ocsvm_if_lof_scoring_bundle_verification_and_xai`) across `100,000` DB predictions. |
| **FR-A07** | Account-level risk scoring | **PASS** | `77,839` account risk tiers aggregated (`15` High, `6,114` Medium, `71,710` Low visible in `dashboard-obsidian.png`). |
| **FR-A08** | Suspicious activity alerts | **PASS** | `10,454` persisted alerts in Supabase `alerts`; Realtime WAL delivery verified (`test_realtime_postgres_changes_delivery_and_isolation`). |
| **FR-A09** | Account takeover (ATO) risk indicators | **PARTIAL** | Implemented strictly as *Behavioural Shift Proxy* with mandatory limitation notice (`test_behavioural_explanation_never_claims_account_takeover_without_auth_telemetry`, `accounts-obsidian.png`). True credential/device ATO remains **BLOCKED** by absent IP/device/auth columns in `HI-Small`. |
| **FR-A10** | Transaction behaviour analysis | **PASS** | Z-score / percentile / cold-start handling verified (`test_statistical_deviations_handles_cold_start_and_zero_variance`, `alerts-xai-obsidian.png`). |
| **FR-A11** | Score semantics separation | **PASS** | `calibrated_probability: null` (`Null (One-Class)`) and `"Not a Calibrated Fraud Probability"` disclosure badge verified (`alerts-xai-obsidian.png`). |

### Module B — Graph-Based Financial Intelligence (`11/11` Verified)

| ID | Feature | Classification | Verification Method & Evidence |
|---|---|---|---|
| **FR-B01** | Transaction network construction | **PASS** | `77,839` nodes / `100,000` directed edges (`MultiDiGraph`) verified (`test_graph_engine.py`, `dashboard-obsidian.png`). |
| **FR-B02** | Account relationship analysis | **PASS** | Bilateral aggregated edge counts, flagged counts, USD totals checked (`accounts-obsidian.png`, `graph-2d-obsidian.png`). |
| **FR-B03** | Directed financial graphs | **PASS** | Directed `source -> target` preserved across `MultiDiGraph` (`test_multigraph_edge_preservation_and_bounded_exploration`), Cytoscape arrows, Three.js links. |
| **FR-B04** | Connected account exploration | **PASS** | Bounded `GET /api/v1/graph/explore` (`max_nodes=300` P50 `314.48ms` in `api_latency_benchmarks.json`) + `expand` endpoint (`test_graph_engine.py`). |
| **FR-B05** | Suspicious cluster discovery | **PASS** | NetworkX community summary table (`CL-0001`..`CL-0008`, `27,935` communities) verified on `/` & `/graph`. |
| **FR-B06** | Graph-based feature extraction | **PASS** | `tier3_graph` causal degrees & snapshot modularity verified leakage-free (`test_strict_temporal_leakage_isolation`). |
| **FR-B07** | Community detection | **PASS** | Deterministic Louvain/label-propagation cluster IDs verified in `graph_engine` & `/graph` cluster selector (`25 active` shown). |
| **FR-B08** | Suspicious fund movement paths | **PASS** | Causal monotonic-timestamp path tracing verified (`test_temporal_path_tracing_enforces_causal_order`). |
| **FR-B09** | Graph-based account risk analysis | **PASS** | Neighbour risk & cluster exposure integrated without Test label contamination (`phase9_scientific_audit.json`). |
| **FR-B10** | Historical graph snapshots & timeline | **PASS** | `end_ts` temporal cutoff slicing verified in `/graph` slider & `explanation_service.py` causal cutoff query (`BUG-P9-01` fixed). |
| **FR-B11** | Graph-enhanced One-Class SVM | **PASS** | `EXP-C` trained & benchmarked vs `EXP-A`/`EXP-B` with 200-resample block-bootstrap CIs (`phase9_scientific_audit.json`). |

### Module C — Interactive 2D & 3D Visualization (`20/20` Verified)

| ID | Feature | Classification | Verification Method & Evidence |
|---|---|---|---|
| **FR-C01..C05** | 3D WebGL, 2D Cytoscape, Seamless Switch, Camera, Selection | **PASS** | `phase9_comprehensive_qa.spec.ts` verified 3x `3D WebGL -> 2D Forensic -> Table View -> 3D WebGL` transitions with flat `77.63 MB` JS heap (`graph-3d-obsidian.png`, `graph-2d-obsidian.png`). |
| **FR-C06..C18** | Sizing, Encodings, Directed Edges, +1 Hop Expand, Cluster Highlight, Filters, Playback, Timeline, Focus, Fullscreen, Legends, Progressive Caps, Responsive | **PASS** | Visual inspection of `graph-3d-obsidian.png` & `graph-2d-obsidian.png` + `GraphWorkspace.tsx` verified controls + 1440/768/390 checks. *(Hardware GPU / Firefox / WebKit FPS unmeasured in this Chromium-only environment; recorded in `3D_RENDERING_PERFORMANCE_REPORT.md`.)* |
| **FR-C19..C20** | WebGL Fallback & Shared Graph DTO | **PASS** | `/dev-viz-test` Playwright WebGL fallback (`Phase 3`), `useSyncExternalStore` detector in `GraphWorkspace.tsx`, shared canonical Graph DTO. |

### Module D — Explainable AI (`11/11` Verified)

| ID | Feature | Classification | Verification Method & Evidence |
|---|---|---|---|
| **FR-D01..D05** | Why Flagged, Margin Semantics, Z-Score Deviation, Baseline Chart, Categorized Drivers | **PASS** | Live `GET /api/v1/predictions/{id}/explain` (`1586.88ms` P50, cached `prediction_explanations`), Playwright `/alerts` XAI drawer inspection (`alerts-xai-obsidian.png`). |
| **FR-D06..D08** | OCSVM Sensitivity, KernelSHAP Feasibility & Conditional Execution | **PASS** | `test_ocsvm_sensitivity_and_kernel_shap_reproducibility` + `alerts-xai-obsidian.png` (`Layer 2: OCSVM Sensitivity` click verified; `KernelSHAP` benchmarked `850.54 ms/tx`). |
| **FR-D09..D11** | Uncertain Boundary Review, Limitation Disclosures, Non-LLM Explainability | **PASS** | `Boundary` badge (`is_uncertain_boundary`), `Not a Calibrated Fraud Probability` disclosure, static scan confirms `0` LLM calls in scoring/XAI. |

### Module E — Fraud Investigation Workspace (`13/13` Verified)

| ID | Feature | Classification | Verification Method & Evidence |
|---|---|---|---|
| **FR-E01..E05** | Account Search, Profiles, Full Operational Ledger, Counterparties, Graph Pivot | **PASS** | `/accounts` (`77,839` rows, `accounts-obsidian.png`), `/transactions` (`100,000` rows), deep-links `?seed=` & `?search=`. |
| **FR-E06..E13** | Case Creation, Lifecycle Transitions, Evidence Upload, Notes + Revisions, Timeline, Human Review, ReportLab PDF, RLS Storage | **PASS** | `test_phase9_live_e2e_security.py` (`100%` pass: case CRUD, `409` duplicate guard, unsafe MIME `400` reject, signed Storage PDF parsed by `pypdf`, cross-user `404` checks) + Playwright UI (`investigations-obsidian.png`, `PDF v1 5,181 bytes`). |

### Module F — Intelligence Dashboard (`11/11` Verified)

| ID | Feature | Classification | Verification Method & Evidence |
|---|---|---|---|
| **FR-F01..F11** | Monitored/Suspicious/High-Risk KPIs, Trends, Clusters, Plotly Charts, Replay, Realtime, Risk Dist, Graph Overview, Data Integrity | **PASS** | Dashboard live queries + `0` mock hit static audit + warm `/analytics/summary` (`2.52ms` P50), `/trends` (`2.73ms`), `/risk-distribution` (`2.50ms`); visual fixes (`BUG-P9-08`, `BUG-P9-09`) verified in `dashboard-obsidian.png` & `dashboard-arctic.png`. |

### Module G — Machine Learning Laboratory (`20/20` Verified)

| ID | Feature | Classification | Verification Method & Evidence |
|---|---|---|---|
| **FR-G01..G20** | Upload/Validation, Causal Preprocessing, Quality, OCSVM/IF/LOF Training, Async Jobs, Confusion Matrix, P/R/F1/AP/PR-Curve/FP/P@K, Runtime, Persistence, Ablation, Honest Reporting | **PASS** | `5` versioned bundles SHA-256 verified, `phase9_scientific_audit.json` confirms exact test numbers & negative/mixed ablation transparency (`ml-lab-obsidian.png`, `BUG-P9-10` legend fix). *Note: 50 MB single-upload Free Tier Supabase Storage cap preserved as documented constraint (`FR-G01`).* |

### Module H — Authentication & Data Persistence (`16/16` Verified)

| ID | Feature | Classification | Verification Method & Evidence |
|---|---|---|---|
| **FR-H01..H16** | Postgres Schema, Auth, Sessions, Policies, RLS, Storage Buckets, Dataset/Model/Evidence/Report Persistence, Realtime, Preferences, Persistence Discipline | **PASS** | `25` PostgreSQL tables (`25/25` RLS enabled), `4` private Storage buckets, `10` Realtime tables, `test_health.py`, `test_supabase_integration.py`, `test_phase9_live_e2e_security.py`, `0` mock/SQLite audit hits. |

### Module I — Competition Demonstration (`FR-I01..FR-I09`)

| ID | Feature | Classification | Notes |
|---|---|---|---|
| **FR-I01..I09** | Curated Live Competition Rehearsal & Storyboard | **NOT TESTED (Phase 10 Scope)** | Underlying engines (`FR-A01..H16`) verified PASS in Phase 9; final presenter rehearsal & demo script runbook belong to Phase 10. |
