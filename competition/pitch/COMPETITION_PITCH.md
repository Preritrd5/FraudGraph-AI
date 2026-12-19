# FraudGraph AI — Competition Pitches (60-Second & 3-Minute Formats)

## 1. 60-Second Elevator Pitch

Every year, global banks lose tens of billions to sophisticated money laundering and account abuse buried inside millions of routine payments—where fewer than 1 in 900 transactions are illicit, and criminals constantly invent unseen transfer topologies. Conventional binary fraud models fail whenever labels lag or fraudsters pivot.

**FraudGraph AI** solves this with **One-Class Support Vector Machines** trained strictly on normal baseline transactions, enriched by chronological **behavioural profiling** and **NetworkX directed graph intelligence** across `5.07 million` IBM AML transactions. Rather than acting as an opaque black-box accuser, FraudGraph AI unites an interactive **3D WebGL and 2D forensic network canvas**, a **three-layer Explainable AI engine** grounded directly in Scikit-learn perturbation sensitivity and constrained `KernelSHAP`, and a **Supabase-backed investigative case workspace** with immutable audit logs and cryptographic PDF reporting. Adding graph topology boosts untouched holdout ROC-AUC by **`+0.153`** (`95% CI [+0.102, +0.201]`), turning raw anomalies into actionable financial intelligence.

---

## 2. 3-Minute Structured Pitch

### The Problem (`0:00–0:45`)
Real financial surveillance faces three hard truths: extreme class imbalance (`0.102%` illicit in IBM AML `HI-Small`), adversarial novelty (new laundering structures unseen in yesterday's labels), and evidentiary accountability (compliance officers cannot freeze accounts on unexplainable probabilities). Most student or hackathon systems leak future timestamps via random splits, ignore cross-bank account ID collisions, or fabricate "explanations" using LLMs.

### Our Scientific & Engineering Solution (`0:45–1:45`)
We engineered **FraudGraph AI** across three synchronized tiers:
1. **Leakage-Free One-Class ML Engine:** All `5,078,345` IBM AML rows are sorted chronologically `(tx_timestamp, row_idx)`, split strictly `60% / 20% / 20%` across time, converted into USD via train-only FX medians across 15 currencies, and profiled strictly over causal `< t` histories. Graph-Enhanced `OneClassSVM` (`EXP-C`) lifts untouched held-out ROC-AUC from `0.569` (Tx-only baseline) to **`0.720`** and doubles Top-500 triage precision over baseline (`0.0040` vs `0.0020`).
2. **Unified 3D & 2D Graph Intelligence Workspace:** Powered by `NetworkX` (`77,839` nodes / `100,000` edges / Louvain communities in the operational slice), investigators explore 3D WebGL or 2D Cytoscape networks from a single canonical Graph DTO, trace multi-hop paths, scrub historical timeline cutoffs, and automatically degrade gracefully if WebGL is unavailable.
3. **Genuine 3-Layer Explainability & Case Management:** Every flagged alert decomposes into statistical z-score deviations, exact `OneClassSVM` sensitivity perturbations (+ on-demand `KernelSHAP`), and causal 1-hop graph context—with `calibrated_probability` honestly left `null` for non-probabilistic margin models—backed by 25 RLS-enforced Supabase PostgreSQL tables, Realtime updates, and ReportLab PDF exports.

### Why FraudGraph AI Stands Out (`1:45–3:00`)
We benchmarked One-Class SVM transparently alongside Isolation Forest (`0.795` ROC-AUC) and LOF Novelty (`0.754` ROC-AUC), disclosed validation-to-test quantile shift candidly, eliminated duplicate UI controls across `320px–1920px` WCAG 2.2 AA verified views, and backed every chart and claim in our report directly from reproducible experimental manifests and end-to-end automated tests.
