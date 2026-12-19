# FraudGraph AI — Machine Learning Research Plan

**Document ID:** `FG-DOC-06`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  

---

## 1. Primary Research Question

> **Does incorporating behavioural and graph-based features improve One-Class SVM anomaly detection performance compared with transaction-level features alone?**

Secondary research questions:
1. How does `OneClassSVM` compare against `IsolationForest` and novelty-mode `LocalOutlierFactor` across identical feature tiers and held-out chronological test splits?
2. What are the operational trade-offs in Precision@K, false-positive burden, training runtime, and inference latency across feature tiers?
3. How sensitive is `OneClassSVM` to unseen laundering topologies when specific graph patterns are held out from validation/earlier windows?

---

## 2. Experimental Matrix

All experiments use the **exact same chronological train / validation / test partitions**, random seeds, and evaluation protocol (`MLR-01`..`MLR-15`).

| Experiment ID | Model Family | Feature Tier | Included Feature Groups | Training Data Scope |
|---|---|---|---|---|
| **EXP-01 (Baseline)** | `sklearn.svm.OneClassSVM` | **Tier 1: Transaction-Only** | Normalized/log monetary amount, FX conversion gap, payment currency, receiving currency, payment format, intra/cross-bank flag, cyclical time-of-day / day-of-week | Normal-only (`Is Laundering = 0`) samples from Train partition |
| **EXP-02 (Behaviour-Enhanced)** | `sklearn.svm.OneClassSVM` | **Tier 2: Transaction + Behaviour** | All Tier 1 features + strictly historical per-account rolling features (1h/24h/7d tx velocity, rolling amount z-score/ratio vs. personal mean/median, time since last tx, novel counterparty flag, currency/channel entropy shift) | Normal-only samples from Train partition |
| **EXP-03 (Graph-Enhanced)** | `sklearn.svm.OneClassSVM` | **Tier 3: Transaction + Behaviour + Graph** | All Tier 2 features + strictly historical NetworkX graph features computed prior to transaction timestamp (sender/receiver in-degree, out-degree, weighted net flow ratio, PageRank, reciprocity, 2-hop cycle/fan-in/fan-out structural indicators, local community density) | Normal-only samples from Train partition |
| **EXP-04 (Benchmark A)** | `sklearn.ensemble.IsolationForest` | Tiers 1, 2, and 3 (paired comparison) | Identical feature matrices to EXP-01, EXP-02, EXP-03 | Normal-only samples from Train partition |
| **EXP-05 (Benchmark B)** | `sklearn.neighbors.LocalOutlierFactor(novelty=True)` | Tiers 1, 2, and 3 (paired comparison) | Identical feature matrices to EXP-01, EXP-02, EXP-03 | Normal-only samples from Train partition |

*(Optional scalability addendum if training-set subsampling limits kernelized `OneClassSVM`: benchmark `Nystroem + SGDOneClassSVM` alongside bounded-sample `OneClassSVM` without replacing `OneClassSVM` as the primary model.)*

---

## 3. Anti-Leakage & Methodological Governance Rules

| Rule ID | Methodological Requirement | Enforcement Mechanism |
|---|---|---|
| **MLR-01** | Chronological train / validation / test split | Partition strictly by `Timestamp` ($T_{\text{train}} < T_{\text{val}} < T_{\text{test}}$). Random row-level `train_test_split` is **strictly prohibited** because it leaks future account trajectories and future graph edges into past predictions. |
| **MLR-02** | Normal-only One-Class SVM training | Filter training matrix $X_{\text{train}}$ strictly to `Is Laundering == 0` so the decision boundary learns normal transaction behaviour without supervised label leakage. |
| **MLR-03** | Zero target leakage | Never use `Is Laundering`, future alert counts, or test-window laundering neighbor counts as input features. (Graph risk spillover features may only use historical confirmed/training-window flags if explicitly documented, or purely structural unsupervised graph topology features—preferring purely structural unsupervised graph features in EXP-03 to avoid label contamination.) |
| **MLR-04** | Zero temporal data leakage | Every behavioural aggregate (e.g., rolling mean) and graph metric (degree, PageRank, reciprocity) for transaction at time $t$ must be computed exclusively from transactions with timestamp $< t$ (or prior causal snapshot window). |
| **MLR-05** | Training-only preprocessing transformations | Fit `StandardScaler`/`RobustScaler`, imputers, and categorical encoders strictly on `X_train` and `.transform()` `X_val` and `X_test`. |
| **MLR-06** | Validation-based threshold & hyperparameter selection | Tune `nu`, `gamma`, `kernel`, and operating decision threshold $\tau$ strictly on the **Validation** partition (which contains both normal and illicit validation transactions). Never tune thresholds on `X_test`. |
| **MLR-07** | Identical held-out test set | Evaluate EXP-01 through EXP-05 on the exact same frozen `X_test` rows and labels. |
| **MLR-08** | Reproducible random seeds | Pin `random_state` / NumPy / Python seeds across any normal-sample subsampling, IF, or SHAP background `kmeans`, and persist seed values in `ml_experiments`. |
| **MLR-09** | Model configuration & lineage tracking | Store feature schema hash, split timestamp cutoffs, hyperparameter dict, scaler params, and git/code version in PostgreSQL for every run. |
| **MLR-10** | Computational scalability testing | Measure and log training wall-clock time, peak memory footprint (where measurable), and per-sample/batch inference latency across increasing sample budgets ($10\text{k}, 25\text{k}, 50\text{k}, 100\text{k}$). |
| **MLR-11** | Unseen anomaly generalization check | Using `*_Patterns.txt` metadata (to be inspected in Phase 2), evaluate detection recall broken down by laundering topology and identify typologies absent from early validation windows. |
| **MLR-12** | Unbiased result reporting | Report all outcomes honestly—including if Graph-Enhanced features increase latency, fail to improve precision on certain channels, or show mixed gains across models. |

---

## 4. Evaluation Metrics & Operational Diagnostics

Because illicit prevalence is ~0.1%, **Accuracy is misleading and must never be used as a headline metric.** Primary evaluation metrics (`FR-G08`..`FR-G17`) are:
1. **Average Precision (PR-AUC)** — primary threshold-independent ranking metric under extreme class imbalance.
2. **Precision-Recall Curves** — visual comparison across EXP-01..EXP-05.
3. **Precision@K** ($K \in \{50, 100, 500, 1000\}$) — measures investigator triage yield within realistic alert-review budgets.
4. **Precision, Recall, F1-Score, and Confusion Matrix** — evaluated on `X_test` at the validation-selected threshold $\tau^*$.
5. **False-Positive Rate & Slice Breakdown** — FP distribution by `Payment Format`, currency, and amount decile.
6. **Training Runtime & Inference Latency** — training seconds and p50/p95 scoring milliseconds.

---

## 5. Explainability & Score Semantics Protocol

- **Raw Anomaly Score:** Signed `decision_function(x)` output from `OneClassSVM` ($< 0$ anomalous side, $\ge 0$ normal side; inverted where needed so higher score = higher anomaly).
- **Composite Risk Score (0–100):** Monotonic operational scaling combining normalized decision margin and multi-domain context for alert prioritization.
- **Calibrated Fraud Probability:** Computed *only* if a supervised post-hoc calibrator (e.g., isotonic/Platt scaling fitted strictly on Validation decision scores with Validation labels) is attached and clearly labeled *"Validation-Calibrated Probability"*. Raw One-Class SVM outputs are **not** probabilities.
- **Model-Specific vs. Statistical XAI:** Every explanation must separate (1) Statistical Deviation ($z$-score / percentile vs. normal baseline) from (2) Model-Specific Contribution (local `OneClassSVM` perturbation sensitivity + constrained on-demand `KernelExplainer` SHAP).
