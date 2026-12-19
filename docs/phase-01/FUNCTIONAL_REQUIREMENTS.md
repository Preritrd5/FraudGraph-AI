# FraudGraph AI — Functional Requirements Specification

**Document ID:** `FG-DOC-02`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  
**Traceability:** Mapped 1:1 to [FEATURE_TRACEABILITY_MATRIX.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-01/FEATURE_TRACEABILITY_MATRIX.md)  

---

## 1. Functional Modules (Modules A–I)

### 1.1 Module A — Fraud Detection Engine (`FR-A`)

| Req ID | Feature Name | Detailed Requirement Specification |
|---|---|---|
| **FR-A01** | Historical transaction replay | Chronologically replay historical transactions from an ingested dataset at configurable playback speeds (e.g., 1x, 5x, 10x, pause/step) to simulate operational ingestion without future leakage. |
| **FR-A02** | Simulated real-time transaction monitoring | Stream replayed or newly submitted synthetic transactions through the active scoring pipeline, publishing scored events and triggered alerts to the UI via Supabase Realtime / backend streaming. |
| **FR-A03** | One-Class SVM anomaly detection | Score incoming and historical transactions using a trained `sklearn.svm.OneClassSVM` model fitted exclusively on normal (non-illicit) training transactions. |
| **FR-A04** | Detection & evaluation of previously unseen abnormal behaviour | Evaluate One-Class SVM's ability to generalize beyond seen illicit patterns by holding out unseen laundering typologies or future temporal windows during evaluation. |
| **FR-A05** | Account behavioural profiling | Compute rolling, strictly historical per-account behavioural baselines (transaction velocity, amount mean/std/max, inter-arrival time, currency/channel diversity, counterparty novelty) prior to each transaction timestamp. |
| **FR-A06** | Dynamic transaction risk scoring | Compute a bounded operational transaction risk score (0–100) derived transparently from the One-Class SVM decision score, threshold margin, and contextual deviation signals. |
| **FR-A07** | Account-level risk scoring | Aggregate transaction-level risk scores, alert frequency, behavioural drift, and graph-based exposure into an auditable account-level risk score (0–100) and tier (`Low`, `Medium`, `High`, `Critical`). |
| **FR-A08** | Suspicious activity alerts | Automatically generate persistent alerts in Supabase when transactions or accounts breach validation-calibrated score thresholds or compound risk rules, recording score metadata and trigger reason codes. |
| **FR-A09** | Account takeover (ATO) risk indicators | Support behavioural-shift ATO risk indicators (sudden burst velocity, extreme amount spike, abrupt payment-format/currency shift, novel destination explosion). **Constraint:** True credential/device/IP ATO signals are unavailable in IBM AML-Data; therefore, indicators must be explicitly labeled as *Behavioural Shift Indicators (Proxy)* unless an enriched schema with session/device/IP telemetry is uploaded. |
| **FR-A10** | Transaction behaviour analysis | Inspect individual transactions against an account's historical distribution (amount percentile, time-of-day/cadence delta, currency mismatch, cross-bank hop). |
| **FR-A11** | Strict score semantics separation | Maintain and display separate fields for (a) **Raw Anomaly Score** (One-Class SVM signed decision function $f(x)$), (b) **Composite Risk Score** (0–100 operational triage index), and (c) **Calibrated Fraud Probability** ($P(y=1 \mid f(x))$, generated *only* when post-hoc validation calibration is fitted and explicitly marked as validation-calibrated). Never treat these three metrics as interchangeable. |

---

### 1.2 Module B — Graph-Based Financial Intelligence (`FR-B`)

| Req ID | Feature Name | Detailed Requirement Specification |
|---|---|---|
| **FR-B01** | Financial transaction network construction | Construct directed multigraphs / weighted directed graphs $G = (V, E)$ using NetworkX where nodes represent unique `(Bank, Account)` entities and directed edges represent aggregated or individual fund transfers. |
| **FR-B02** | Account relationship analysis | Quantify bilateral and multi-hop relationship strength (transfer count, total/mean volume, reciprocity, net flow imbalance, shared counterparties). |
| **FR-B03** | Directed financial transaction graphs | Preserve sender $\rightarrow$ receiver directionality, timestamps, currencies, payment formats, and laundering/anomaly annotations across backend graph structures and serialized API payloads. |
| **FR-B04** | Connected account exploration | Provide bounded $k$-hop neighbourhood expansion ($k = 1, 2, 3$ with configurable node/edge caps) from any seed account or transaction. |
| **FR-B05** | Suspicious network & cluster discovery | Identify densely connected, cyclic, fan-in/fan-out, or scatter-gather subgraphs exhibiting elevated mean anomaly/risk scores. |
| **FR-B06** | Graph-based feature extraction | Extract genuine structural features per account/edge (in-degree, out-degree, weighted degree, PageRank, betweenness/ego-clustering approximations, reciprocity, cycle participation indicator, 1-hop/2-hop risk spillover computed strictly from historical data). |
| **FR-B07** | Community detection | Execute graph community detection (e.g., Louvain / greedy modularity on undirected projection or label propagation) to assign cluster IDs and calculate cluster-level risk density. |
| **FR-B08** | Suspicious fund movement analysis | Trace directed multi-hop fund flow paths (source $\rightarrow$ intermediary $\rightarrow$ sink), detecting rapid pass-through ("layering") and amount-splitting/consolidation ratios. |
| **FR-B09** | Graph-based account risk analysis | Compute network-contextualized account risk incorporating structural centrality and proximity to flagged counterparties without circular leakage from test labels. |
| **FR-B10** | Historical graph snapshots & temporal network analysis | Construct time-windowed graph snapshots ($G_{t_1}, G_{t_2}, \dots$) to track network topology evolution, emerging clusters, and temporal edge activation. |
| **FR-B11** | Graph-enhanced One-Class SVM | Train and evaluate `OneClassSVM` models combining transaction-level, behavioural, and strictly historical graph-based features (Experiment 3 in ML Research Plan). |

---

### 1.3 Module C — Advanced Interactive 2D and 3D Visualization (`FR-C`)

| Req ID | Feature Name | Detailed Requirement Specification |
|---|---|---|
| **FR-C01** | Interactive 3D financial transaction networks | Render interactive WebGL 3D force-directed graphs using Three.js and `react-force-graph-3d` with smooth camera navigation and node/edge shaders/materials. |
| **FR-C02** | Interactive 2D financial investigation graphs | Render crisp, analytical 2D investigation graphs using `Cytoscape.js` with deterministic/hierarchical/force layouts tailored for forensic inspection. |
| **FR-C03** | Seamless switching between 2D and 3D modes | Toggle between 2D and 3D views while preserving selected node/edge IDs, active filters, and loaded graph state. |
| **FR-C04** | Rotation, zooming, panning & camera controls | Provide mouse/touch orbit, zoom, pan, fit-to-view, reset-camera, and smooth fly-to-node camera transitions in 3D, plus pan/zoom/fit in 2D. |
| **FR-C05** | Node and edge selection | Clicking or keyboard-selecting any account node or transaction edge opens an synchronized inspector drawer with scores, features, and actions. |
| **FR-C06** | Dynamic node sizing | Scale node radius dynamically by selectable metric (total volume, degree centrality, risk score, or alert count). |
| **FR-C07** | Risk-based visual encodings | Map account/edge risk tiers to accessible semantic palettes (distinct across Obsidian dark and Arctic light themes, paired with shape/border/stroke encodings for colorblind accessibility). |
| **FR-C08** | Directed transaction edges | Render directional arrowheads and optional directional particle pulses along edges to show fund flow direction and transfer magnitude. |
| **FR-C09** | Account neighbourhood expansion | Allow investigators to expand 1-hop inbound/outbound neighbours directly from any selected node via bounded backend queries. |
| **FR-C10** | Suspicious cluster highlighting | Visually isolate or highlight detected communities and high-risk clusters while dimming unrelated background nodes. |
| **FR-C11** | Graph filtering by time, amount & risk | Filter visible nodes and edges client/server-side by timestamp window, min/max monetary amount, payment format, and risk threshold. |
| **FR-C12** | Historical transaction playback | Animate transaction edges appearing over chronological time steps synchronized with replay controls. |
| **FR-C13** | Timeline controls | Provide play/pause, speed selector, time-window scrubber, and step-forward/backward controls for temporal graph snapshots. |
| **FR-C14** | Account focus mode | Isolate a focal account and its $k$-hop ego-network with a single click, hiding non-adjacent clutter. |
| **FR-C15** | Full-screen investigation workspace | Expand the graph canvas to full-viewport workspace mode with collapsible floating control/inspector panels. |
| **FR-C16** | Interactive legends | Provide clickable legend items to toggle visibility or highlight specific risk tiers, edge directions, or community types. |
| **FR-C17** | Progressive graph rendering | Load and render bounded subgraphs progressively (e.g., top-risk seed + incremental hop expansion) with explicit node/edge budget indicators to prevent browser freezes. |
| **FR-C18** | Responsive graph controls | Adapt graph toolbars, drawers, and touch gestures cleanly across desktop, laptop, tablet, and mobile viewports. |
| **FR-C19** | Functional fallback for limited graphics capabilities | Automatically detect missing/disabled WebGL or low-capability environments (and offer a user preference toggle) to fall back seamlessly to the 2D `Cytoscape.js` renderer with full analytical parity. |
| **FR-C20** | Shared underlying graph data model | Both 2D (`Cytoscape.js`) and 3D (`react-force-graph-3d`) renderers must consume a single canonical Graph DTO schema fetched from the backend API. |

---

### 1.4 Module D — Explainable AI (`FR-D`)

| Req ID | Feature Name | Detailed Requirement Specification |
|---|---|---|
| **FR-D01** | Explain why transactions were flagged | Present a structured explanation breakdown for every flagged transaction showing raw decision score, threshold distance, and top contributing signals. |
| **FR-D02** | Anomaly score interpretation | Translate the raw `OneClassSVM.decision_function` margin (negative = outside learned normal boundary, positive = inside normal boundary) into clear, mathematically accurate human-readable guidance. |
| **FR-D03** | Feature deviation analysis | Compute and visualize exact statistical deviations ($z$-score, robust median/IQR deviation, empirical percentile) relative to the account's historical normal baseline and global normal population. |
| **FR-D04** | Normal versus abnormal behaviour comparison | Display side-by-side comparison charts/tables contrasting a flagged transaction/account's observed metrics against its historical normal distribution. |
| **FR-D05** | Identification of contributing risk factors | Rank and categorize top contributing drivers across Transaction, Behavioural, and Graph feature groups. |
| **FR-D06** | Model sensitivity analysis | Evaluate how local perturbations to key input features (e.g., $\pm 1\sigma$ or baseline replacement) shift the `OneClassSVM` decision score. |
| **FR-D07** | Model-specific feature contribution analysis | Provide genuine model-specific attribution for `OneClassSVM` (constrained `shap.KernelExplainer` with `shap.kmeans` background summarization on demand, plus permutation/perturbation sensitivity). |
| **FR-D08** | Evaluation of SHAP feasibility | Benchmark and document runtime, variance, and sample-budget boundaries of `KernelExplainer` on `OneClassSVM` in ML Lab, exposing exact computation latency and sample-count metadata in the UI. |
| **FR-D09** | Human verification of uncertain predictions | Highlight borderline predictions near the decision hyperplane ($|f(x)| < \epsilon$) for explicit human analyst review (`Confirmed Suspicious`, `False Positive / Benign`, `Needs Further Investigation`). |
| **FR-D10** | Transparent communication of model limitations | Display contextual notices explaining novelty-detection assumptions, false-positive tradeoffs, synthetic dataset constraints, and the difference between statistical deviation and model attribution. |
| **FR-D11** | Strict prohibition of LLM substitution for XAI | Enforce in architecture and code review that no external LLM (including Gemini) is used to generate or fabricate ML feature attributions, anomaly scores, or model explanations. |

---

### 1.5 Module E — Fraud Investigation Workspace (`FR-E`)

| Req ID | Feature Name | Detailed Requirement Specification |
|---|---|---|
| **FR-E01** | Account search | Search accounts by Account ID, Bank ID, risk tier, or cluster ID with paginated, indexed server-side queries. |
| **FR-E02** | Account intelligence profiles | Provide unified profile pages displaying entity metadata, risk trajectory, behavioural fingerprint, graph centrality metrics, and active alerts/cases. |
| **FR-E03** | Complete transaction histories within available dataset | Retrieve and paginate an account's complete inbound and outbound transaction ledger available in the active dataset slice. |
| **FR-E04** | Connected account investigation | Inspect ranked counterparties (frequent senders/receivers, high-risk peers, shared intermediaries) with direct pivot links. |
| **FR-E05** | Suspicious network exploration | Launch an account or case directly into a pre-seeded 2D/3D Graph Intelligence subgraph from the workspace. |
| **FR-E06** | Investigation case creation | Create formal investigation cases from alerts, accounts, or transaction selections with title, priority, assigned investigator, and initial linked entities. |
| **FR-E07** | Case status management | Transition cases through audited workflow states (`Open`, `In Review`, `Escalated`, `Closed - Confirmed Suspicious`, `Closed - False Positive`). |
| **FR-E08** | Evidence management | Link transactions, alerts, accounts, graph snapshots, and uploaded supporting files (stored in Supabase Storage) as case evidence items. |
| **FR-E09** | Investigator notes | Create, edit, and timestamp structured investigator notes attached to cases and persisted in PostgreSQL. |
| **FR-E10** | Investigation history & timelines | Automatically record an immutable chronological audit trail of status transitions, evidence attachments, note updates, and human review verdicts. |
| **FR-E11** | Human review of suspicious transactions | Record analyst dispositions (`True Positive / Suspicious`, `False Positive`, `Uncertain`) on flagged transactions and feed disposition labels into false-positive analysis in ML Lab. |
| **FR-E12** | Investigation report generation | Generate downloadable structured investigation reports (JSON/Markdown/PDF-ready export) containing case summary, linked transactions, XAI explanations, graph snapshot metadata, and analyst findings, stored in Supabase Storage. |
| **FR-E13** | Persistent investigation records | Persist all cases, notes, evidence links, review dispositions, and reports in Supabase PostgreSQL/Storage with RLS protection. |

---

### 1.6 Module F — Intelligence Dashboard (`FR-F`)

| Req ID | Feature Name | Detailed Requirement Specification |
|---|---|---|
| **FR-F01** | Total monitored transactions | Display exact count of ingested/monitored transactions over selected time windows and replay states. |
| **FR-F02** | Suspicious transaction counts | Display exact count and percentage rate of transactions flagged by the active model/threshold. |
| **FR-F03** | High-risk account counts | Display count of accounts currently classified in `High` and `Critical` risk tiers. |
| **FR-F04** | Financial risk trends | Visualize time-series trends of transaction volume, anomaly score quantiles, and alert velocity using Plotly. |
| **FR-F05** | Suspicious network cluster analytics | Summarize top high-risk communities (cluster size, internal volume, density, mean risk score) computed from NetworkX analysis. |
| **FR-F06** | Interactive analytical charts | Provide interactive Plotly visualizations with hover tooltips, zoom/brush filtering, and cross-filtering links to detailed views. |
| **FR-F07** | Historical & current replay statistics | Display distinct telemetry comparing historical batch baseline metrics vs. active historical replay / simulated stream statistics. |
| **FR-F08** | Live simulated alerts | Render a real-time updating feed of newly triggered suspicious activity alerts pushed via Supabase Realtime / stream listener. |
| **FR-F09** | Risk distribution visualization | Plot distributions of raw anomaly scores and composite risk scores across normal vs. flagged populations. |
| **FR-F10** | Graph intelligence overview | Present summary network KPIs (active nodes, directed edges, detected communities, high-risk hub count) with deep links to Graph Intelligence. |
| **FR-F11** | Authentic data calculation integrity | Every KPI, chart series, and cluster summary on the Dashboard must be queried and aggregated strictly from actual ingested database/model outputs—zero mocked or static numbers. |

---

### 1.7 Module G — Machine Learning Laboratory (`FR-G`)

| Req ID | Feature Name | Detailed Requirement Specification |
|---|---|---|
| **FR-G01** | Dataset upload with supported schema validation | Allow authorized users to upload CSV/Parquet datasets (via Supabase Storage / backend streaming) and validate required columns, data types, timestamps, and non-empty constraints against supported schemas. |
| **FR-G02** | Dataset preprocessing | Execute reproducible, leakage-free preprocessing (timestamp parsing, currency normalization/encoding, missing-value handling, training-only scalers/encoders). |
| **FR-G03** | Dataset quality analysis | Compute and display row/column counts, missingness rates, duplicate checks, class imbalance ratios, currency/payment format breakdown, and temporal span diagnostics. |
| **FR-G04** | One-Class SVM training & evaluation | Configure and run `OneClassSVM` training jobs (`kernel`, `nu`, `gamma`) exclusively on normal training samples and evaluate on validation/test partitions. |
| **FR-G05** | Isolation Forest comparison | Train and evaluate `sklearn.ensemble.IsolationForest` on identical splits and feature sets as a benchmark. |
| **FR-G06** | Local Outlier Factor comparison | Train and evaluate `sklearn.neighbors.LocalOutlierFactor(novelty=True)` on identical splits and feature sets as a novelty-detection benchmark. |
| **FR-G07** | Model training & evaluation workflows | Manage asynchronous background training runs with progress status, hyperparameter configuration logging, random seed pinning, and cancellation/error handling. |
| **FR-G08** | Confusion matrix | Compute and visualize confusion matrices at validation-selected operating thresholds. |
| **FR-G09** | Precision | Calculate and report Precision on validation and held-out test partitions. |
| **FR-G10** | Recall | Calculate and report Recall (Detection Rate) on validation and held-out test partitions. |
| **FR-G11** | F1-score | Calculate and report F1-score on validation and held-out test partitions. |
| **FR-G12** | Average precision (PR-AUC) | Calculate and report Average Precision (`average_precision_score`) suited for severe class imbalance. |
| **FR-G13** | Precision-recall curves | Plot interactive comparative Precision-Recall curves across models and feature tiers using Plotly. |
| **FR-G14** | False-positive analysis | Analyze false positives by payment format, amount bucket, currency, and human-reviewed dispositions to quantify operational alert burden. |
| **FR-G15** | Precision@K | Compute and display `Precision@K` (e.g., $K \in \{50, 100, 500, 1000\}$) reflecting realistic investigator review capacity. |
| **FR-G16** | Model performance visualization | Render side-by-side metric comparison charts across Experiment 1 (Transaction), Experiment 2 (Behaviour), Experiment 3 (Graph-Enhanced), IF, and LOF. |
| **FR-G17** | Training runtime & inference latency | Measure and persist wall-clock training duration (seconds) and per-sample / batch inference latency (ms) for every evaluated model. |
| **FR-G18** | Model persistence & versioning | Serialize trained pipelines (scaler + feature metadata + estimator) via `Joblib`, upload artifacts to Supabase Storage, and register versioned metadata in PostgreSQL with active-model promotion. |
| **FR-G19** | Feature-tier ablation comparison | Systematically compare Transaction-only vs. Behaviour-enhanced vs. Graph-enhanced One-Class SVM models on identical held-out test sets. |
| **FR-G20** | Unbiased experimental reporting | Never fabricate experimental metrics or guarantee in advance that graph-enhanced features outperform baselines; report exact observed results including regressions or trade-offs. |

---

### 1.8 Module H — Authentication and Data Persistence (`FR-H`)

| Req ID | Feature Name | Detailed Requirement Specification |
|---|---|---|
| **FR-H01** | PostgreSQL database management | Use Supabase PostgreSQL as the single authoritative relational store for operational transactions, accounts, predictions, alerts, cases, and ML experiment logs. |
| **FR-H02** | User authentication | Authenticate users using Supabase Auth (email/password or configured providers) with JWT verification on both Next.js and FastAPI boundaries. |
| **FR-H03** | Session management | Maintain secure, refreshable user sessions via Supabase SSR / Auth helpers without exposing secret keys client-side. |
| **FR-H04** | Database access policies | Enforce least-privilege PostgreSQL grants and schema isolation; ensure `SUPABASE_SECRET_KEY` is strictly server-side. |
| **FR-H05** | Row Level Security (RLS) | Enable RLS on all application tables with explicit policies scoping investigator-owned data, shared workspace data, and service-role ML ingestion jobs. |
| **FR-H06** | File & report storage | Store exported investigation reports and case evidence attachments in private Supabase Storage buckets accessed via signed URLs. |
| **FR-H07** | Dataset storage | Store uploaded dataset files and dataset manifests in Supabase Storage (within tier size constraints, supplemented by reproducible backend working files for multi-million-row raw processing). |
| **FR-H08** | Model artifact storage | Store versioned `.joblib` model artifacts and evaluation metadata in Supabase Storage linked to model registry rows. |
| **FR-H09** | Real-time functionality | Use Supabase Realtime subscriptions to push live replay alerts, training job status updates, and case updates to connected clients. |
| **FR-H10** | Persistent application preferences | Persist user theme (`obsidian` / `arctic`), reduced-motion preference, default graph mode (`2d` / `3d`), and table preferences in PostgreSQL. |
| **FR-H11** | Transactions & account records | Persist ingested operational transaction windows and derived account profile records in indexed PostgreSQL tables. |
| **FR-H12** | Predictions & anomaly scores | Persist raw anomaly scores, composite risk scores, calibrated probabilities (when applicable), model version ID, and explanation summaries per scored transaction. |
| **FR-H13** | Alerts & investigation cases | Persist generated alerts, case records, case-evidence mappings, notes, and audit events. |
| **FR-H14** | Model training & evaluation records | Persist experiment runs, hyperparameters, dataset split hashes, metrics, PR curve points, and latency benchmarks. |
| **FR-H15** | Investigation reports | Persist report metadata in PostgreSQL and generated report files in Supabase Storage. |
| **FR-H16** | Persistence discipline & minimal surface | Avoid `localStorage`/SQLite/mock backends as persistent stores (temporary in-memory/working ML caches permitted only for transient computation), and do not build an unnecessary admin management module. |

---

### 1.9 Module I — Competition Demonstration (`FR-I`)

| Req ID | Feature Name | Detailed Requirement Specification |
|---|---|---|
| **FR-I01** | Historical transaction replay | Demonstrate deterministic historical replay of a curated competition timeline window directly inside the live app. |
| **FR-I02** | Simulated financial activity | Demonstrate controlled synthetic transaction injection/replay showing live pipeline ingestion. |
| **FR-I03** | Live model inference demonstration | Display real-time One-Class SVM scoring latency and decision-margin evaluation on live/replayed transactions. |
| **FR-I04** | Suspicious activity alert generation | Demonstrate automatic alert creation and live Supabase Realtime notification on the Dashboard and Alerts view. |
| **FR-I05** | Interactive graph investigation | Demonstrate switching seamlessly between 3D and 2D financial networks, expanding neighbourhoods, highlighting suspicious clusters, and scrubbing temporal snapshots. |
| **FR-I06** | Explainable anomaly detection | Demonstrate side-by-side statistical deviations, model-specific sensitivity/SHAP contributions, and uncertainty verification on a flagged transaction. |
| **FR-I07** | End-to-end investigation workflow | Walk smoothly from Alert $\rightarrow$ Transaction XAI $\rightarrow$ Graph Cluster $\rightarrow$ Account Profile $\rightarrow$ Case Creation $\rightarrow$ Notes/Evidence $\rightarrow$ Exported Report. |
| **FR-I08** | Comparative machine learning results | Present verified, reproducible comparative results across Baseline, Behaviour, and Graph-Enhanced One-Class SVM plus Isolation Forest and LOF in ML Lab. |
| **FR-I09** | Reproducible experimental evidence | Ensure every demonstration metric links back to stored experiment IDs, random seeds, dataset hashes, and persisted artifacts. |

---

## 2. Detailed Page-by-Page Requirements (`PG-01` to `PG-10`)

### PG-01: Intelligence Dashboard
- **Primary Purpose:** Executive and operational command center summarizing system-wide transaction monitoring, risk trends, active alerts, and graph cluster intelligence.
- **User Interactions:** Select time window / replay state; click KPI cards to drill down; hover/zoom Plotly charts; click live alert feed rows to inspect or escalate; jump to 2D/3D Graph Intelligence for top clusters.
- **Functional Requirements:** `FR-F01`..`FR-F11`, `FR-A01`, `FR-A02`, `FR-A08`, `FR-H09`.
- **Required Data:** Aggregated transaction counts, suspicious rates, high-risk account counts, time-series risk/volume bins, score histograms, top NetworkX communities, recent alerts.
- **Backend Dependencies:** FastAPI aggregation endpoints (`/api/v1/dashboard/summary`, `/trends`, `/clusters`), replay controller status.
- **ML Dependencies:** Active One-Class SVM model metadata, scored transaction outputs.
- **Graph Analytics Dependencies:** Precomputed/cached NetworkX community summaries and network KPIs.
- **Supabase Dependencies:** PostgreSQL aggregations/views, Supabase Realtime channel for live alerts, Auth session check.
- **Responsive Behaviour:** Desktop multi-column asymmetric command grid; laptop 2-column grid; tablet/mobile single-column prioritized stack (KPIs $\rightarrow$ live alerts $\rightarrow$ trend chart $\rightarrow$ cluster summary).
- **Loading, Error & Empty States:** Domain-shaped skeleton cards/chart placeholders; non-blocking error banners with retry; empty-dataset state guiding user to load/ingest sample or upload dataset in ML Lab.
- **Accessibility Requirements:** WCAG 2.2 AA contrast, keyboard-accessible chart toggles/tabular data fallbacks, ARIA live region (polite) for new critical alerts, `prefers-reduced-motion` compliant transitions.
- **Completion Criteria:** 100% of displayed metrics match PostgreSQL/backend aggregates; zero dummy numbers; live alert updates verified via Realtime; responsive across 375px–1920px+ with zero overflow.

### PG-02: Transaction Monitor
- **Primary Purpose:** Live and historical transaction monitoring workbench combining replay controls, real-time scoring inspection, tabular triage, and quick XAI/human verification.
- **User Interactions:** Start/pause/adjust speed of historical replay; submit simulated synthetic transaction; filter/sort TanStack Table by time, amount, currency, payment format, risk tier, review status; click row to open XAI + score-semantics side drawer; submit human review disposition.
- **Functional Requirements:** `FR-A01`..`FR-A11`, `FR-D01`..`FR-D04`, `FR-D09`, `FR-D10`, `FR-E11`.
- **Required Data:** Paginated transaction records, raw anomaly score, composite risk score, optional calibrated probability, top deviation drivers, account history snippet, human disposition status.
- **Backend Dependencies:** Replay engine API, live scoring endpoint (`POST /api/v1/transactions/score`), paginated query endpoint, disposition endpoint.
- **ML Dependencies:** Active `OneClassSVM` pipeline, feature builder (historical transaction + behaviour + graph features), statistical deviation calculator.
- **Graph Analytics Dependencies:** Incremental/cached historical account graph features for scored transactions; link to open transaction in Graph Intelligence.
- **Supabase Dependencies:** PostgreSQL `transactions`, `predictions`, `human_reviews`; Realtime stream for newly replayed/scored rows.
- **Responsive Behaviour:** Full-width virtualized/paginated table + collapsible side inspector on desktop; card-row hybrid or horizontally scrollable sticky-ID table + bottom sheet inspector on mobile/tablet.
- **Loading, Error & Empty States:** Row-level skeleton shimmer; scoring error toast/inline alert with fallback detail; empty filter result reset button.
- **Accessibility Requirements:** Full keyboard navigation across table rows and inspector tabs, `aria-sort` headers, screen-reader labels distinguishing Anomaly Score vs. Risk Score vs. Probability.
- **Completion Criteria:** Replay smoothly scores and persists real transactions; score semantics clearly separated; human dispositions saved in Supabase; zero console errors.

### PG-03: Graph Intelligence
- **Primary Purpose:** Interactive 2D and 3D financial network investigation canvas for discovering suspicious clusters, tracing multi-hop fund flows, and analyzing temporal network evolution.
- **User Interactions:** Switch 2D (`Cytoscape.js`) $\leftrightarrow$ 3D (`react-force-graph-3d`); orbit/zoom/pan/fit/reset camera; click node/edge to inspect; expand 1-hop/2-hop neighbours; toggle Focus Mode or Full-Screen; filter by time, amount, risk; scrub temporal playback; highlight detected communities; click legend items; export subgraph snapshot to Investigation Case.
- **Functional Requirements:** `FR-B01`..`FR-B10`, `FR-C01`..`FR-C20`.
- **Required Data:** Canonical Graph DTO (`nodes[]` with risk/centrality/community attributes, `edges[]` with direction/amount/timestamp/score), temporal snapshot frames, cluster summaries.
- **Backend Dependencies:** NetworkX subgraph query API, $k$-hop expansion endpoint, path/fund-flow tracer, community & snapshot endpoints.
- **ML Dependencies:** Node/edge anomaly and risk scores from active model.
- **Graph Analytics Dependencies:** NetworkX ego-graph extraction, PageRank/degree/betweenness, Louvain/modularity communities, temporal slicing.
- **Supabase Dependencies:** Persisted graph snapshots/bookmarks, Auth session, case-evidence snapshot upload.
- **Responsive Behaviour:** Desktop canvas + collapsible left filter rail + right inspector; mobile/tablet compact floating toolbar + bottom drawer + automatic WebGL performance check / 2D fallback prompt.
- **Loading, Error & Empty States:** Progressive loading indicator with node/edge count budget; WebGL-unavailable banner triggering automatic 2D Cytoscape fallback; empty seed prompt with top-risk cluster quick-load buttons.
- **Accessibility Requirements:** Keyboard camera/zoom/reset controls, accessible focus-node selector combobox (so users aren't forced to rely solely on 3D raycasting), high-contrast risk encodings, reduced-motion disables particle animations.
- **Completion Criteria:** Shared data model drives both 2D and 3D views; switching preserves selection/filters; progressive rendering caps large graphs safely; WebGL fallback works cleanly.

### PG-04: Account Intelligence
- **Primary Purpose:** Forensic deep-dive into a single financial account's identity, behavioural baseline, risk trajectory, counterparty network, and complete dataset ledger.
- **User Interactions:** Search/select account; inspect behavioural baseline vs. current shift radar/distribution charts; inspect ATO Behavioural Shift Indicator (with explicit dataset-limitation disclosure); browse paginated full transaction history; explore ranked counterparties; open ego-graph or create investigation case.
- **Functional Requirements:** `FR-A05`, `FR-A07`, `FR-A09`, `FR-A10`, `FR-B02`, `FR-B04`, `FR-B09`, `FR-D03`, `FR-D04`, `FR-E01`..`FR-E06`.
- **Required Data:** Account profile summary, historical rolling behavioural baseline statistics, risk score history, full inbound/outbound transactions, ranked neighbours, graph centrality metrics, linked alerts/cases.
- **Backend Dependencies:** Account search & profile API, behavioural comparison endpoint, paginated account ledger API, ego-network summary API.
- **ML Dependencies:** Account-level risk aggregation, statistical deviation metrics, behavioural drift scores.
- **Graph Analytics Dependencies:** Account in/out degree, PageRank, community ID, reciprocity, 1-hop risk exposure.
- **Supabase Dependencies:** Indexed queries on `accounts`, `transactions`, `predictions`, `alerts`, `cases`.
- **Responsive Behaviour:** Sticky account summary header + tabbed/sectioned analytical panels on desktop; single-column accordion/tab layout on smaller screens.
- **Loading, Error & Empty States:** Account-not-found / invalid ID state with search suggestions; skeleton charts; empty alert/case sub-panels with create-case CTA.
- **Accessibility Requirements:** Accessible data tables for all charts, semantic headings, clear tooltip/keyboard access on behavioural comparison visuals.
- **Completion Criteria:** Search returns accurate indexed accounts; full dataset transaction history paginates cleanly; ATO proxy disclaimer clearly visible; direct pivot to Graph Intelligence & Case creation works.

### PG-05: Suspicious Activity Alerts
- **Primary Purpose:** Operational triage queue for reviewing, prioritizing, verifying, and escalating suspicious transaction and account alerts.
- **User Interactions:** Filter by severity, status (`New`, `Acknowledged`, `Under Review`, `Escalated`, `Dismissed`), score range, or model version; inspect alert trigger & XAI summary; mark disposition (True/False Positive); batch or single escalate into Investigation Case.
- **Functional Requirements:** `FR-A08`, `FR-D01`, `FR-D09`, `FR-E06`, `FR-E11`, `FR-H09`, `FR-H13`.
- **Required Data:** Alert records, linked transaction/account IDs, raw anomaly score, risk score, uncertainty flag, current status, assigned analyst, disposition history.
- **Backend Dependencies:** Alert list/filter API, status & disposition update endpoints, alert-to-case escalation endpoint.
- **ML Dependencies:** Triggering model version, explanation summary, boundary uncertainty indicator.
- **Graph Analytics Dependencies:** Optional cluster/hub badge showing whether alerted entity belongs to a suspicious community.
- **Supabase Dependencies:** `alerts`, `human_reviews`, `investigation_cases`, Realtime live insert/update subscription.
- **Responsive Behaviour:** Split triage list + detail preview pane on desktop; full-screen list $\rightarrow$ detail modal/drawer on mobile/tablet.
- **Loading, Error & Empty States:** Real-time connection indicator; optimistic/confirmed error rollback on disposition failure; clean "All Caught Up / No Matching Alerts" empty state.
- **Accessibility Requirements:** Keyboard triage shortcuts/focus management, status badges using icon + text (not color alone), clear focus ring.
- **Completion Criteria:** Real-time alerts appear without manual refresh; dispositions persist to Supabase; escalation creates pre-populated case reliably.

### PG-06: Fraud Investigation Workspace
- **Primary Purpose:** Persistent case-management and forensic reporting environment for investigating suspicious accounts, networks, and transactions end to end.
- **User Interactions:** Create/open cases; change case status with audit logging; attach transactions, alerts, accounts, graph snapshots, and uploaded evidence files; author/edit timestamped notes; review immutable timeline; generate, preview, and download formal investigation reports.
- **Functional Requirements:** `FR-E05`..`FR-E13`, `FR-H06`, `FR-H13`, `FR-H15`.
- **Required Data:** Case metadata, status history, linked entity IDs, evidence records & signed Storage URLs, investigator notes, report artifacts.
- **Backend Dependencies:** Case CRUD & workflow API, evidence attachment & signed-URL proxy, report generator service (Markdown/JSON/PDF-ready output).
- **ML Dependencies:** Embedded XAI explanation snapshots for linked transactions/accounts.
- **Graph Analytics Dependencies:** Embedded subgraph snapshot data / deep link back to Graph Intelligence at saved state.
- **Supabase Dependencies:** `investigation_cases`, `case_evidence`, `case_notes`, `case_audit_logs`, `investigation_reports`, private Supabase Storage buckets with RLS.
- **Responsive Behaviour:** 3-pane forensic workspace (Case List / Active Case Tabs / Evidence & Timeline Rail) on wide desktop; stacked tab workspace on laptop/tablet/mobile.
- **Loading, Error & Empty States:** Unsaved-note warning; upload validation & size-limit feedback; empty case creation onboarding prompt.
- **Accessibility Requirements:** Accessible rich-text/markdown note editor, labeled timeline list semantics, keyboard-navigable evidence cards and modal previews.
- **Completion Criteria:** Full lifecycle (create $\rightarrow$ attach evidence $\rightarrow$ add note $\rightarrow$ transition status $\rightarrow$ generate & store report) persists in Supabase across page reloads and adheres to RLS.

### PG-07: Machine Learning Laboratory
- **Primary Purpose:** Reproducible data-mining and model-experimentation workbench for dataset ingestion/quality analysis, training `OneClassSVM` ablations alongside `IsolationForest` and `LOF`, evaluating metrics, running SHAP feasibility checks, and managing model versions.
- **User Interactions:** Upload dataset & run schema validation; inspect dataset quality report; configure & launch training runs (Baseline, Behaviour, Graph-Enhanced One-Class SVM, IF, LOF); monitor async job progress; compare PR curves, confusion matrices, Precision@K, false-positive breakdowns, and runtime/latency; inspect SHAP feasibility benchmark; promote validated model version to Active.
- **Functional Requirements:** `FR-B11`, `FR-D07`, `FR-D08`, `FR-G01`..`FR-G20`, `FR-H07`, `FR-H08`, `FR-H14`.
- **Required Data:** Dataset manifests & quality profiles, experiment run configs, training/val/test chronological split metadata, metric payloads, PR curve coordinates, confusion matrices, false-positive slices, latency stats, Joblib artifact registry.
- **Backend Dependencies:** Dataset upload/validation API, async ML training runner, evaluation & false-positive analysis endpoints, SHAP benchmark endpoint, model registry/promotion API.
- **ML Dependencies:** Scikit-learn (`OneClassSVM`, `IsolationForest`, `LocalOutlierFactor`, `StandardScaler`/`RobustScaler`), Pandas, NumPy, Joblib, SHAP (`KernelExplainer`).
- **Graph Analytics Dependencies:** Historical-only NetworkX graph feature extraction pipeline for Experiment 3.
- **Supabase Dependencies:** `datasets`, `ml_experiments`, `ml_models`, `ml_evaluations`, Supabase Storage for datasets & `.joblib` artifacts, Realtime job progress updates.
- **Responsive Behaviour:** Experiment builder + comparison matrix + interactive Plotly charts on desktop; stacked wizard + scrollable metric tables on tablet/mobile.
- **Loading, Error & Empty States:** Streaming/polling progress bars with elapsed time; explicit schema validation error table highlighting offending columns; clear warning if dataset lacks ground-truth labels for supervised evaluation metrics.
- **Accessibility Requirements:** Accessible multi-step form controls, descriptive table equivalents for PR curves/confusion matrices, high-contrast chart series.
- **Completion Criteria:** Uploads validate strictly; chronological normal-only training runs end-to-end; all required metrics and latency stats persist; active model promotion updates live inference engine without code changes.

### PG-08: Authentication Screens
- **Primary Purpose:** Secure sign-in, account registration/session handling, and password recovery powered by Supabase Auth.
- **User Interactions:** Enter credentials, toggle password visibility, submit sign-in/sign-up/reset requests, view clear validation or auth error feedback.
- **Functional Requirements:** `FR-H02`, `FR-H03`.
- **Dependencies:** Supabase Auth (`@supabase/ssr` / Next.js middleware), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- **Responsive / Loading / Error / Accessibility:** Centered split command-center layout; disabled loading buttons; non-enumerating auth error messages; WCAG 2.2 AA form labels, error announcements (`aria-live`), full keyboard tab order.
- **Completion Criteria:** Unauthenticated users cannot access protected routes or APIs; authenticated session persists securely across refreshes and server components.

### PG-09: Account Settings & Preferences
- **Primary Purpose:** Allow authenticated investigators to manage persistent UI/accessibility preferences and inspect current session metadata.
- **User Interactions:** Switch theme (Obsidian Intelligence / Arctic Intelligence), toggle reduced motion, choose default Graph view (2D/3D) and rendering quality cap, sign out.
- **Functional Requirements:** `FR-C19`, `FR-H03`, `FR-H10`.
- **Dependencies:** PostgreSQL `user_preferences` table with RLS (`auth.uid() = user_id`), Supabase Auth.
- **Responsive / Loading / Error / Accessibility:** Clean settings layout; instant theme application synced to DB; clear save confirmation; accessible switch controls.
- **Completion Criteria:** Preferences persist in Supabase across devices/sessions without relying on `localStorage` as the primary store.

### PG-10: System-State Screens & Boundaries
- **Primary Purpose:** Provide deterministic, informative recovery experiences for routing errors, authorization blocks, backend unavailability, empty datasets, and WebGL-restricted devices.
- **User Interactions:** Navigate back safely, retry failed API calls, trigger 2D graph fallback, or jump to dataset ingestion in ML Lab.
- **Functional Requirements:** `FR-C19`, `FR-H02`..`FR-H05`.
- **Dependencies:** Next.js `error.tsx` / `not-found.tsx`, FastAPI health-check endpoint, WebGL capability detector.
- **Completion Criteria:** Zero unstyled crash screens; zero leaked stack traces or secrets in production error states; clear recovery CTAs.
