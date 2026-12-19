# FraudGraph AI — Final Machine Learning Scientific Report

**Document ID:** `FG-P10-06` | **Core Prescribed Algorithm:** Scikit-learn `OneClassSVM` (`RBF`) | **Authoritative Benchmark Source:** [phase9_scientific_audit.json](file:///C:/Users/Ananya/FraudGraph-AI/data/processed/phase9_scientific_audit.json), [ml_experiments_summary.json](file:///C:/Users/Ananya/FraudGraph-AI/data/processed/ml_experiments_summary.json)

---

## 1. Scientific Integrity & Leakage-Free Experimental Design

1. **Positional Validation & Chronological Ordering:** `HI-Small_Trans.csv` (`5,078,345` rows, `475,664,283` bytes, SHA-256 `b19d39f5...b040`) contained duplicate `"Account"` headers and `2,418,736` non-monotonic transitions. All ingestion reads positionally (`col 2` sender, `col 4` receiver) and sorts deterministically by `(tx_timestamp, source_row_index)`.
2. **Strict Chronological Partitions (`60% / 20% / 20%`):**
   - `Train` (`3,047,007` rows, `2022-09-01 00:00` to `2022-09-06 13:36 UTC`): normal-only (`Is Laundering == 0`) training matrix and FX median estimation (`15` currencies -> USD).
   - `Validation` (`1,015,669` rows, `2022-09-06 13:36` to `2022-09-08 16:12 UTC`, `1,082` illicit): hyperparameter & quantile threshold estimation (`1% / 5%` FPR).
   - `Test` (`1,015,669` rows, `2022-09-08 16:12` to `2022-09-18 16:18 UTC`, `1,797` illicit): untouched holdout evaluation, audited independently via the `150,000`-row disjoint early-Test window (`causal_range [4062676, 4212676]`, `184` illicit = `0.1227%`).

## 2. Ablation & Benchmark Outcomes (`150k` Untouched Holdout + Full Test)

| Model | Untouched `150k` ROC-AUC | Untouched `150k` AP | Matched Top-1000 Precision | Full `1.015M` Test AP / Recall / P@500 | Fit Runtime |
|---|---|---|---|---|---|
| **`EXP-A` OCSVM Tier 1 (Tx)** | `0.56914` | `0.00133` | `0.001` | `0.00391` / `0.00000` / `0.0020` | `178.07s` |
| **`EXP-B` OCSVM Tier 2 (Behav)** | `0.69269` | `0.00254` | `0.001` | `0.00242` / `0.02949` / `0.0020` | `250.53s` |
| **`EXP-C` OCSVM Tier 3 (Graph)** | **`0.72037`** | `0.00223` | **`0.003`** | `0.00360` / `0.07290` / **`0.0040`** | `437.71s` |
| **`EXP-D` Isolation Forest (T3)** | `0.79453` | `0.00294` | `0.001` | `0.00526` / `0.00000` / `0.0040` | `44.60s` |
| **`EXP-E` LOF Novelty (T3)** | `0.75429` | `0.00291` | `0.001` | `0.00469` / `0.14469` / `0.0000` | `43.13s` |

### Block-Bootstrap Statistical Significance & Candid Caveats
- **200 Block-Bootstrap Resamples:** `EXP-C` minus `EXP-A` = **`+0.15266` ROC-AUC** (`95% CI [+0.10206, +0.20072]`) and **`+0.00090` AP** (`95% CI [+0.00051, +0.00129]`).
- **Validation Threshold Shift:** Static validation quantiles (`1%` / `5%`) under-fire on `EXP-C` across later Test traffic (`0` hits at val-calibrated cutoff on the `150k` slice despite leading `0.003` Top-1000 triage precision), motivating rank-ordered queues and ongoing human triage feedback rather than fixed cutoffs.
- **Reproducibility:** Seed checks (`seed=42`: `1,192` SVs, `0.7041` ROC-AUC; `seed=99`: `1,193` SVs, `0.70651` ROC-AUC) + SHA-256 verification passed for `5/5` persisted `.joblib` models.
