# FraudGraph AI — Academic Research Abstract

**Project Title:** FraudGraph AI – An Explainable Financial Fraud Detection and Graph-Based Investigation Platform  
**Subject:** Data Mining Tools and Techniques | **Topic:** One-Class Classification  
**Author / Institution:** `[INSERT STUDENT NAME(S)]`, `[INSERT ROLL NUMBER(S)]`, `[INSERT DEPARTMENT & INSTITUTION NAME]`  

---

Financial fraud and illicit fund-laundering surveillance operate under severe class imbalance (`~0.102%` illicit transactions in realistic banking simulations), constantly evolving adversarial patterns, and strict evidentiary requirements where automated predictions must function as investigative indicators rather than automated accusations. Supervised binary classifiers depend on large, timely volumes of confirmed fraud labels and degrade when previously unseen transfer topologies emerge.

**FraudGraph AI** presents a reproducible full-stack financial intelligence and network investigation platform built around **Scikit-learn One-Class SVM** (`RBF` kernel, normal-only training) augmented by chronological **behavioural profiling** and **NetworkX directed graph intelligence**, persisted in **Supabase PostgreSQL** (`25` RLS-protected tables) and explored through synchronized **3D WebGL** (`Three.js` / `react-force-graph-3d`) and **2D Forensic** (`Cytoscape.js`) network workspaces in **Next.js** and **FastAPI**.

Evaluated strictly on chronological partitions of the `5,078,345`-row **IBM Transactions for Anti-Money Laundering (`HI-Small`)** dataset (`515,088` canonical bank-scoped accounts across `30,528` institutions, sorted `(tx_timestamp, row_idx)` prior to splitting `60% / 20% / 20%` with train-only FX normalization and causal `< t` feature windows), incorporating behavioural and NetworkX graph features (`EXP-C`) increased untouched held-out Test (`150,000` disjoint records) **ROC-AUC** from **`0.56914`** (Transaction-only Baseline `EXP-A`) to **`0.72037`** (`+0.15266` block-bootstrap mean lift, `95% CI [+0.10206, +0.20072]`) and **Precision@1000** from **`0.001`** to **`0.003`**, while surfacing complementary precision-recall trade-offs against Isolation Forest (`ROC-AUC 0.79453`, `AP 0.00294`) and Local Outlier Factor novelty (`ROC-AUC 0.75429`, `AP 0.00291`). A genuine three-layer Explainable AI engine separates statistical baseline deviation, direct One-Class SVM sensitivity perturbation (with optional constrained `KernelSHAP`), and causal 1-hop graph context inside an end-to-end human verification and PDF dossier workflow.

**Keywords:** One-Class Classification, One-Class SVM, Anti-Money Laundering, Graph Analytics, NetworkX, Explainable AI, Temporal Data Leakage Prevention, Interactive 3D Network Visualization.
