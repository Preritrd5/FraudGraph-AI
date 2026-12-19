# FraudGraph AI — Phase 5 Comparative ML Models Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Modules:** `backend/app/ml/trainer.py`, `backend/app/ml/schema.py`  
**Evaluated Partition:** Locked Held-Out Test (`1,015,669` transactions, `1,797` positives, `0.001769` base rate) & Validation (`1,015,669` transactions, `1,082` positives)

---

## 1. Benchmark Suite Configuration

Alongside primary One-Class SVM models (`EXP-A` .. `EXP-C`), two standard novelty/anomaly benchmark algorithms from `scikit-learn` were evaluated identically on the full `tier3_graph` feature matrix:
- **Isolation Forest (`isolation_forest-tier3_graph-n25000-20261214123527`):** `n_estimators=250`, `max_samples=512`, fitted on `25,000` normal training samples (`44.602s` fit + eval runtime; artifact `1,265,488` bytes).
- **Local Outlier Factor Novelty (`lof-tier3_graph-n10000-20261214124313`):** `n_neighbors=25`, `metric='minkowski'`, `novelty=True`, fitted on `10,000` normal training samples due to $O(N \cdot d)$ memory & query complexity (`43.131s` runtime; artifact `2,643,296` bytes).

---

## 2. Empirical Head-to-Head Comparison

| Model Tag | Tier | Val AP | Test AP | Test P | Test R | Test F1 | Test FPR | Test ROC-AUC | Test P50 Latency | Artifact Size |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `EXP-A`: OCSVM | `tier1_tx` | `0.00115` | `0.00391` | `0.00000` | `0.00000` | `0.00000` | `0.00009` | `0.63437` | `9.19 ms` | `15,110 B` |
| `EXP-B`: OCSVM | `tier2_behaviour` | `0.00212` | `0.00242` | `0.00144` | `0.02949` | `0.00274` | `0.03628` | `0.61507` | `6.08 ms` | `73,449 B` |
| `EXP-C`: OCSVM *(Active)* | `tier3_graph` | `0.00213` | `0.00360` | `0.00134` | `0.07290` | `0.00263` | `0.09625` | `0.74696` | `7.48 ms` | `221,461 B` |
| `Isolation Forest` | `tier3_graph` | `0.00286` | **`0.00526`** | `0.00000` | `0.00000` | `0.00000` | **`0.00034`** | **`0.83336`** | `26.78 ms` | `1,265,488 B` |
| `LOF (novelty)` | `tier3_graph` | **`0.00341`** | `0.00469` | **`0.00386`** | **`0.14469`** | **`0.00751`** | `0.06625` | `0.79486` | `13.55 ms` | `2,643,296 B` |

---

## 3. Methodological & Scientific Interpretation

1. **Precision-Recall Challenge under `0.10%` Base Rate:** With only `1,797` laundering positives across `1,015,669` held-out transactions, unsupervised anomaly detectors operate under severe class imbalance where random scoring yields `~0.00177` Average Precision. Every model on `tier3_graph` (`0.00360` .. `0.00526` Test AP) exceeds the random baseline (`2x`–`3x` lift).
2. **Threshold vs Ranking Trade-off (Isolation Forest vs OCSVM / LOF):** Isolation Forest achieved the highest continuous ranking discrimination (`Test AP = 0.00526`, `Test ROC-AUC = 0.83336`) and lowest single-alert noise (`FPR = 0.00034`), yet its default Scikit-learn binary threshold (`offset_ = -0.5`) predicted `0` positives (`Test Recall = 0.0`) without custom validation calibration. By contrast, `EXP-C` One-Class SVM caught `131` laundering transactions (`7.29%` recall, `135` on validation = `12.48%` recall) at `7.48 ms` single-tx inference, making it ~`3.6x` faster than Isolation Forest (`26.78 ms`) with `5.7x` smaller storage (`221 KB` vs `1.26 MB`).
3. **LOF Spatial Trade-off:** `LOF` attained `14.47%` Test Recall (`260` positives, catching `33.42%` of `GATHER-SCATTER`), but required storing `10,000` neighborhood training vectors (`2.64 MB`, `~12x` larger than OCSVM) and nearly double the inference latency (`13.55 ms`).
4. **Selection Principle:** In compliance with project specifications, `EXP-C` (`OneClassSVM tier3_graph`) serves as the active production model while `Isolation Forest` and `LOF` remain persisted in Supabase `ml_models` / `ml_evaluations` for reproducible side-by-side comparison inside `/ml-lab`.
