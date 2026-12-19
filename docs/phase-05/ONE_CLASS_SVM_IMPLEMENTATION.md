# FraudGraph AI — Phase 5 One-Class SVM Implementation Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Core Algorithm:** `sklearn.svm.OneClassSVM` (Schölkopf RBF Kernel One-Class Support Vector Machine)  
**Source Modules:** `backend/app/ml/trainer.py`, `backend/app/ml/registry.py`, `backend/app/ml/xai_foundations.py`

---

## 1. Central One-Class Classification Architecture

One-Class SVM remains the mandatory centerpiece across all three feature hierarchy experiments (`EXP-A`, `EXP-B`, `EXP-C`):

1. **`EXP-A` (`tier1_tx`) — Transaction Baseline:**  
   - Model Tag: `one_class_svm-tier1_tx-n25000-20261213083241` (`model_id=ec819517-9d77-46e8-ab5a-36e925fc3c3b`)  
   - Hyperparameters: `kernel='rbf'`, `nu=0.01`, `gamma='scale'`  
   - Features: `2` categorical (`payment_format`, `payment_currency_bucket`) + `10` numeric transaction attributes.
2. **`EXP-B` (`tier2_behaviour`) — Behaviour-Enhanced OCSVM:**  
   - Model Tag: `one_class_svm-tier2_behaviour-n25000-20261214115951`  
   - Hyperparameters: `kernel='rbf'`, `nu=0.05`, `gamma='scale'`  
   - Features: Tier 1 + `14` causal behavioural attributes.
3. **`EXP-C` (`tier3_graph`) — Graph-Enhanced OCSVM (Active Promoted Production Model):**  
   - Model Tag: `one_class_svm-tier3_graph-n25000-20261214123345` (`active_model_id=7a628a19-cc0d-4ece-89b5-f077ef158efb`)  
   - Hyperparameters: `kernel='rbf'`, `nu=0.03`, `gamma=0.05`  
   - Features: Tier 1 + Tier 2 + `11` historical NetworkX graph attributes (`35` numeric + `2` categorical).

---

## 2. Normal-Only Training Strategy & Decision Boundaries

- All One-Class SVM models are trained strictly on `is_laundering == 0` samples chronologically subsampled from the training partition (`2022-09-01` .. `2022-09-06T13:36:00Z`), capped at `25,000` normal observations per grid-search candidate after empirical scaling analysis (`5,000 .. 49,999` samples).
- Preprocessing (`ColumnTransformer`) scales numeric inputs with `StandardScaler` after median imputation and encodes categoricals with `OneHotEncoder(handle_unknown='ignore')` inside the unified Scikit-learn `Pipeline`.
- **Scoring Sign Convention:** `scikit-learn` `decision_function(X)` yields negative values for outliers; FraudGraph AI records `anomaly_score = -decision_function(X)` so **higher values strictly indicate stronger deviation from the learned normal hypersphere**, and maps `anomaly_score` monotonically via the persisted empirical validation ECDF to a `0–100` risk scale (`Low`, `Medium`, `High`, `Critical`).
- Hyperparameters (`nu`, `gamma`) were selected strictly on Validation (`1,015,669` rows) Average Precision / F1 without consulting Held-Out Test (`1,015,669` rows).

---

## 3. Empirical Runtime & Support Vector Footprint (`EXP-A` .. `EXP-C`)

| Experiment | Train Subsample | Grid + Final Train Sec | Artifact Size (Bytes) | Val AP | Test ROC-AUC | Single-Tx P50 Inference Latency |
|---|---:|---:|---:|---:|---:|---:|
| `EXP-A` (`tier1_tx`) | `25,000` normal | `178.069` | `15,110` | `0.00115` | `0.63437` | `9.1888 ms` (`p95: 10.67 ms`) |
| `EXP-B` (`tier2_behaviour`) | `25,000` normal | `250.533` | `73,449` | `0.00212` | `0.61507` | `6.0844 ms` (`p95: 9.08 ms`) |
| `EXP-C` (`tier3_graph`, Active) | `25,000` normal | `437.714` | `221,461` | `0.00213` | `0.74696` | `7.4777 ms` (`p95: 9.95 ms`) |

*Note:* Adding behavioural and graph context increased validation Average Precision from `0.00115` (`EXP-A`) to `0.00213` (`EXP-C`, `+85.2%` relative Val AP lift) and Test ROC-AUC from `0.63437` to `0.74696`, while single-transaction inference remained consistently sub-`10 ms` (`7.48 ms` p50).
