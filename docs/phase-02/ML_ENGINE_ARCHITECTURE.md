# FraudGraph AI — Machine Learning Engine Architecture

**Document ID:** `FG-P2-DOC-05`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Core Algorithm:** `sklearn.svm.OneClassSVM` (Finalized & Immutable)  

---

## 1. Model Architecture & Experimental Tiers

```mermaid
flowchart TB
    T["Chronological Split<br/>Train Normal (y=0) | Val (y in 0,1) | Test (y in 0,1)"]
    T --> S["Deterministic Normal Sample Budget<br/>5K / 10K / 25K / 50K"]
    S --> F1["Tier 1: Transaction-Only<br/>(Model A Baseline)"]
    S --> F2["Tier 2: Tx + Causal Behaviour<br/>(Model B Behaviour-Enhanced)"]
    S --> F3["Tier 3: Tx + Behaviour + Historical Graph<br/>(Model C Graph-Enhanced)"]
    F1 & F2 & F3 --> P["Scikit-learn Pipeline<br/>ColumnTransformer(OHE + RobustScaler) -> Estimator"]
    P --> E1["Primary: OneClassSVM"]
    P --> E2["Benchmark 1: IsolationForest"]
    P --> E3["Benchmark 2: LocalOutlierFactor(novelty=True)"]
    E1 & E2 & E3 --> V["Validation Threshold & Hyperparameter Selection"]
    V --> X["Frozen Test Evaluation + Joblib Registry"]
```

### 1.1 Experimental Models
1. **Model A — Transaction-Level Baseline (`EXP-01`):** `OneClassSVM` trained on Tier 1 transaction-only features.
2. **Model B — Behaviour-Enhanced (`EXP-02`):** `OneClassSVM` trained on Tier 1 + Tier 2 causal historical account features.
3. **Model C — Graph-Enhanced (`EXP-03`):** `OneClassSVM` trained on Tier 1 + Tier 2 + Tier 3 strictly historical NetworkX graph features.
4. **Benchmark Model 1 (`EXP-04`):** `sklearn.ensemble.IsolationForest` evaluated across matching feature tiers on identical train/val/test partitions.
5. **Benchmark Model 2 (`EXP-05`):** `sklearn.neighbors.LocalOutlierFactor(novelty=True)` evaluated across matching feature tiers (subject to bounded normal sample size due to $\mathcal{O}(n \cdot d)$ / KD-tree inference cost).

---

## 2. One-Class SVM Training & Scalability Strategy

- **Normal-Only Fitting (`MLR-02`):** `OneClassSVM` receives **only** `is_laundering == 0` samples from the Train partition so the hyperplane encloses learned normal financial activity.
- **Computational Scalability & Sample Budget:** Because `LIBSVM` scales $\mathcal{O}(n^2)\text{–}\mathcal{O}(n^3)$, training benchmarks will systematically evaluate deterministic normal-sample budgets of **$n \in \{5{,}000,\; 10{,}000,\; 25{,}000,\; 50{,}000\}$** (and up to $100{,}000$ only if hardware runtime/RAM benchmark permits in Phase 5), using **stratified chronological/format normal sampling** with pinned `random_state` so `Reinvestment` self-loops (~73.8% of raw sample) do not starve non-reinvestment formats (`ACH`, `Wire`, `Cheque`, etc.) inside the support boundary. *(Note: larger $n$ is never assumed to outperform smaller, well-conditioned $n$; empirical PR-AUC and runtime decide.)*
- **Kernel & Hyperparameter Search (Validation-Driven):**
  - Primary kernels evaluated: `rbf` (default non-linear manifold) vs. `linear` (fast baseline check).
  - Grid/random search strictly on Validation Average Precision / `Precision@K`:
    - `nu` $\in \{0.005, 0.01, 0.02, 0.05, 0.10\}$
    - `gamma` $\in \{\text{'scale'}, \text{'auto'}, 0.01, 0.05, 0.1\}$
  - Tune `cache_size=1024` (MB) during training to minimize LIBSVM kernel recomputation.

---

## 3. Scoring, Thresholding & Cold-Start Account Handling

### 3.1 Strict Separation of Score Types (`FR-A11`)
1. **Raw Anomaly Score (`raw_anomaly_score`):** `signed_margin = model.decision_function(X)[i]` (negative = outside normal boundary). Stored alongside `anomaly_magnitude = -signed_margin` so higher magnitude indicates stronger anomaly.
2. **Threshold Selection (`tau_val`):** Determined on Validation set to balance Precision/Recall or target review capacity (`Precision@K`), rather than assuming `decision_function == 0` is operationally optimal under 0.1% prevalence.
3. **Composite Transaction Risk Score (`0.00–100.00`):** Monotonic transformation around `tau_val` mapping signed margin + severity percentiles into `[0, 100]` for operational sorting (`Low < 40`, `Medium 40–69.99`, `High 70–84.99`, `Critical >= 85`). **Explicitly not a probability.**
4. **Calibrated Fraud Probability (`calibrated_probability`, Nullable):** Computed *only* if a post-hoc `IsotonicRegression` or sigmoid calibrator fitted strictly on Validation `(decision_function, y_val)` is attached and labeled *"Validation-Calibrated Probability"*.

### 3.2 Account-Level Risk Aggregation
Per account $a$ over active operational horizon:
$$\text{AccountRisk}(a) = \text{clip}\!\left(0.45 \cdot \max_{t \in a} R_t + 0.30 \cdot \text{Top3Mean}(R_t) + 0.15 \cdot \text{AlertDensityFactor}(a) + 0.10 \cdot \text{GraphExposure}(a),\; 0,\; 100\right)$$
*(Weights are transparent operational triage parameters documented in UI tooltips, not opaque ML claims.)*

### 3.3 Cold-Start Account Handling
When an account has `0` prior transactions (`hist_tx_count == 0`) or `0` prior graph edges:
- `is_cold_start = 1` binary indicator feature is explicitly passed to the model.
- Rolling amount ratio defaults to `1.0` (neutral ratio relative to current transaction / global normal median), inter-arrival time defaults to global normal median + `has_prior_tx = 0` mask, and graph degrees/PageRank default to `0.0`.
- Prevents `NaN` failures and lets the model distinguish genuine first-time accounts from established accounts exhibiting sudden shifts.

---

## 4. Inference, Versioning & Unseen Anomaly Evaluation

- **Model Persistence & Lineage:** Every trained model saves a single Scikit-learn `Pipeline` + metadata manifest (`model_id`, `experiment_id`, `feature_tier`, `schema_hash`, `split_cutoffs`, `random_seed`, `fx_table`, `threshold_tau`, `sklearn_version`, `sha256_digest`) via `Joblib` into private Supabase Storage (`models/` bucket) and `ml_models` PostgreSQL table.
- **Batch & Replay Inference:** Replay and live scoring fetch the active verified `.joblib` pipeline from local verified cache (synced with Storage SHA-256 check), assemble Tier 1–3 causal features from incremental account/graph state caches, and output predictions in $\le 50\text{ ms}$ p95.
- **Unseen Anomaly Evaluation Protocol (`FR-A04`, `MLR-11`):**
  1. **Temporal Unseen Evaluation:** Chronological test window tests naturally occurring future laundering chains never seen during training or validation tuning.
  2. **Typology-Stratified Recall:** Using `HI-Small_Patterns.txt` pattern tags (`FAN-OUT`, `CYCLE`, `SCATTER-GATHER`, `BIPARTITE`, etc.) mapped strictly in evaluation, compute per-typology recall in Test. If specific typologies are absent from Validation (never touched in threshold selection), report recall separately as **"Unseen Typology Generalization"** without contaminating `OneClassSVM` normal-only fitting.
- **Unbiased Reporting (`FR-G20`):** All metrics (`Precision`, `Recall`, `F1`, `Average Precision`, `PR Curve`, `Precision@K`, `FPR`, `Training Runtime`, `Inference Latency`) are recorded identically across `EXP-01..05` on frozen `X_test`, preserving negative or null feature-tier deltas honestly.
