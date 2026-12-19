# FraudGraph AI — High-Fidelity Page Design Specifications

**Document ID:** `FG-P3-DOC-05`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  

*(Note: Actual operational pages are scheduled for Phases 4–8. This document defines the finalized high-fidelity spatial layout, hierarchy, responsive behaviour, state specs, and dependencies for all 7 primary pages + supporting screens.)*

---

## 1. Page 1 — Intelligence Dashboard (`PG-01`)
- **Spatial Composition (Asymmetric Command Grid, NO uniform rectangular card walls):**
  - **Top Telemetry Strip (12-col):** Compact 4-segment segmented metrics bar (`Monitored Transactions`, `Suspicious Rate`, `High/Critical Accounts`, `Active Model & Replay Mode Badge`) using hairline vertical dividers (`1px solid var(--border-primary)`) rather than disconnected floating boxes.
  - **Primary Analytical Row (8 / 4 Split):** Left 8 cols = Interactive Plotly **Financial Activity & Risk Trend** dual-axis time-series chart with brush/window selector; Right 4 cols = **Live Simulated Alerts Stream** (Supabase Realtime feed with severity icon + score margin + quick *Investigate* pivot).
  - **Secondary Intelligence Row (5 / 4 / 3 Split):** Left 5 cols = **Risk Score Distribution** (Anomaly vs. Composite Risk histogram); Middle 4 cols = **Top Suspicious Network Clusters** ranked table with *Open in 3D/2D Graph* button; Right 3 cols = **Prioritized Investigation Activity** (open cases & recent analyst verdicts).
- **Tablet (`768–1023px`):** 2-col stacked layout (Telemetry Strip 2x2 $\rightarrow$ Trend Chart full-width $\rightarrow$ Live Alerts + Risk Distribution $\rightarrow$ Clusters).
- **Mobile (`320–767px`):** Vertical prioritized stack (Live Alerts & Telemetry $\rightarrow$ Compact Trend Chart $\rightarrow$ Top Clusters).
- **Themes / States / A11y:** Obsidian & Arctic Plotly layout sync; geometry-matched chart skeletons; empty-dataset CTA to ML Lab; `aria-live="polite"` alert count announcement + tabular chart fallback toggle.
- **Dependencies:** FastAPI `/dashboard/summary`, `/dashboard/trends`, Supabase Realtime `alerts`.

## 2. Page 2 — Transaction Monitor (`PG-02`)
- **Spatial Composition:**
  - **Top Replay Control Bar:** Explicitly labeled **`SIMULATED HISTORICAL MONITORING`** pill + Play / Pause / Resume / Stop / Reset + Speed selector (`1x`–`25x`) + progress bar + *Simulate Synthetic Transaction* modal trigger.
  - **Filter Ribbon:** Search input, Timestamp range, Amount USD min/max, Payment Format multi-select, Risk Tier pills, Flagged-only toggle.
  - **Primary Ledger (`TanStack Table`) + Slide-Over XAI Drawer (`480px`):** High-density tabular rows (`tabular-nums` on amounts, timestamps, **Raw Anomaly Score**, **Composite Risk Score**, **Calibrated Probability**). Clicking any row opens the right-hand slide-over drawer with score interpretation, statistical deviations, account history link, and analyst disposition buttons.
- **Tablet / Mobile:** Horizontal contained table scroll with sticky `tx_id`/risk badge column + bottom-sheet XAI drawer on mobile (`<768px`).
- **A11y / States:** `aria-sort` column headers, full keyboard row activation (`Enter`), skeleton rows during query fetch, explicit filter-reset empty state.
- **Dependencies:** `/transactions`, `/replay/*`, `/inference/score`, `/xai/transactions/{id}`, Supabase Realtime `replay_sessions`.

## 3. Page 3 — Graph Intelligence (`PG-03` — Signature Experience)
- **Spatial Composition:** Maximize canvas area (`>= 75%` of viewport):
  - **Top Floating Compact Toolbar:** `2D (Cytoscape)` $\leftrightarrow$ `3D (WebGL)` mode switcher, Account Focus Search combobox, `Hops (1|2|3)` selector, `Size By` selector (`Volume | Degree | Risk | Alerts`), Fit/Reset camera, Full-Screen toggle, Active Node/Edge Budget badge (`e.g. 184 / 500 nodes`).
  - **Collapsible Left Filter & Cluster Rail (`280px`):** Time-window, min-risk slider, min-amount USD, payment format chips, Louvain Community Highlight list, and Interactive Legend.
  - **Collapsible Right Forensic Inspector (`340px`):** Selected Node or Edge details, *Expand 1-Hop Neighbours*, *Focus Ego-Network*, *View Account Profile*, *Attach Snapshot to Case*.
  - **Bottom Timeline Playback Scrubber (`52px`):** Play/Pause, speed, chronological time slider (`FR-C12`, `FR-C13`).
- **Tablet / Mobile:** Left/right rails collapse into single-tap bottom drawers (`44px` touch buttons); auto-prompts or defaults to 2D Cytoscape if WebGL2 unavailable (`FR-C19`).
- **A11y / States:** Accessible node-jump combobox alternative to 3D raycasting; reduced-motion disables link particles; explicit non-WebGL 2D fallback banner.
- **Dependencies:** `/graph/subgraph`, `/graph/expand`, `/graph/clusters`, `/graph/paths`, `react-force-graph-3d`, `cytoscape`.

## 4. Page 4 — Account Intelligence (`PG-04`)
- **Spatial Composition:**
  - **Account Header Strip:** Canonical ID (`010:8000EBD30`), Bank Code badge, Risk Tier + Composite Score, **ATO Behavioural Shift Proxy Indicator** (with permanent tooltip/banner clarifying *"Behavioural shift proxy only — dataset lacks device/IP/auth telemetry"*), *Explore in Graph* & *Open Case* CTAs.
  - **2-Col Behavioural & Flow Row:** Left = Account Behavioural Baseline vs. Recent Activity (Plotly comparison); Right = Inbound vs. Outbound Flow & Ego-Network mini-preview + Ranked Counterparties table.
  - **Full Dataset Ledger Tab:** Paginated inbound/outbound transactions + Historical Anomaly Trajectory chart.
- **Responsive / States / A11y:** Tabs collapse cleanly on mobile; invalid Account ID shows search suggestions; tabular alternatives for all Plotly charts.
- **Dependencies:** `/accounts/{id}`, `/accounts/{id}/transactions`, `/accounts/{id}/counterparties`.

## 5. Page 5 — Suspicious Activity Alerts (`PG-05`)
- **Spatial Composition (Master-Detail Triage Split):**
  - **Left Queue (`5 cols`):** Searchable, filterable priority alert list (`New`, `Acknowledged`, `Under Review`, `Escalated`, `Dismissed`) clearly badged as **`MODEL-GENERATED INDICATOR`** (distinct from **`HUMAN VERIFIED`** outcomes).
  - **Right Forensic Triage Pane (`7 cols`):** Transaction summary, Raw Anomaly Score vs. Risk Score, Feature Deviation bars, Model Sensitivity summary, Related Account snapshot, Human Review verdict controls (`Confirmed Suspicious`, `False Positive`, `Uncertain`), and *Escalate to Investigation Case* workflow.
- **Responsive / States / A11y:** Mobile uses list $\rightarrow$ detail drawer route; optimistic rollback toast on update error; status badges combine icon + text.
- **Dependencies:** `/alerts`, `/alerts/{id}/review`, `/alerts/{id}/escalate`, Realtime `alerts`.

## 6. Page 6 — Fraud Investigation Workspace (`PG-06`)
- **Spatial Composition (3-Pane Forensic Workbench):**
  - **Left Case Directory (`260px`):** Filterable case list by status (`Open`, `In Review`, `Escalated`, `Closed`) and priority + *New Case* dialog.
  - **Center Case Workspace (`flex-1`):** Header with audited status transitions + Tabs (`Overview & Linked Entities`, `Evidence Vault`, `Investigator Notes`, `Related Network`, `Export Report`).
  - **Right Immutable Timeline Rail (`300px`):** Chronological `audit_logs` feed (status transitions, evidence additions, note edits, review verdicts).
- **Responsive / States / A11y:** Stacks cleanly into tabbed view on `<1024px`; unsaved-note guard; sanitized markdown notes; accessible modal evidence previews.
- **Dependencies:** `/cases/*`, `/cases/{id}/evidence`, `/cases/{id}/reports`, private Supabase Storage signed URLs.

## 7. Page 7 — Machine Learning Laboratory (`PG-07`)
- **Spatial Composition (4-Tab Scientific Workbench):**
  - **Tab 1 — Dataset & Quality:** Upload CSV/Parquet (with schema validation table & tier size cap notice), missingness/imbalance/currency/format diagnostics.
  - **Tab 2 — Training & Experiment Runner:** Select Algorithm (`OneClassSVM` primary, `IsolationForest`, `LOF`), Feature Tier (`Tier 1 Tx`, `Tier 2 Behaviour`, `Tier 3 Graph`), Normal Sample Budget (`5k/10k/25k/50k`), Kernel/Nu/Gamma, Random Seed, plus live progress bar (`Realtime`).
  - **Tab 3 — Model Comparison & Metrics:** Overlaid **Precision-Recall Curves** (Plotly), side-by-side `EXP-01..05` table (`Precision`, `Recall`, `F1`, `Average Precision`, `Precision@K`, `FPR`, `Train Time`, `Inference ms`), Confusion Matrices, False-Positive Slice breakdown, and SHAP Feasibility Benchmark table.
  - **Tab 4 — Model Registry:** Versioned `.joblib` artifacts with SHA-256 checksums and *Promote to Active Scoring Model* button.
- **Dependencies:** `/datasets/*`, `/ml/experiments/*`, `/ml/evaluations/*`, `/ml/models/*`.

## 8. Supporting Screens (`PG-08`, `PG-09`, `PG-10`)
- **Login / Register / Forgot Password (`PG-08`):** Split layout — Left compact command-center brand & system scope notice (`Synthetic AML Research Platform`); Right clean Radix/accessible Auth card.
- **User Profile & Preferences (`PG-09`):** Obsidian/Arctic theme toggle, Reduced Motion switch, Default Graph Mode (`2D`/`3D`) and node cap (`50–1500`), session info (no admin user-management console).
- **Auth Errors / 403 / 404 / 500 (`PG-10`):** Calm structured recovery card with `request_id` (if API error), safe back/retry actions, and zero leaked stack traces.
