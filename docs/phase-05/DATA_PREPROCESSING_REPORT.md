# FraudGraph AI — Phase 5 Data Preprocessing Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Modules:** `backend/app/ml/ingestion.py`, `backend/app/ml/schema.py`, `backend/app/ml/features.py`, `backend/app/ml/trainer.py`  
**Compiled Corpus:** `data/processed/hi_small_features.parquet` (`5,078,345` rows)

---

## 1. Chronological Sorting & Determinism

Because raw CSV transitions in `HI-Small_Trans.csv` exhibit `2,418,736` out-of-order timestamp transitions (`hi_small_manifest.json`), `ingestion.py` enforces strict global chronological ordering prior to any rolling behavioural or graph state aggregation:
- Parsed `Timestamp` strings via Pandas explicit format into integer epoch seconds (`dt.as_unit("s").astype("int64")` compatible with Pandas 3.x).
- Preserved original CSV line order `raw_row_idx` to break same-minute ties deterministically via `(tx_epoch_sec, raw_row_idx)`, yielding monotonic `causal_order_index` in `[0, 5,078,344]`.

---

## 2. Currency-Aware Normalization & Multi-Currency Safety

Directly comparing unscaled nominal values across `15` currencies (e.g., `Japanese Yen` vs `US Dollar` vs `Bitcoin`) creates false outliers. To prevent currency distortion:
- Original raw monetary columns (`amount_paid`, `payment_currency`, `amount_received`, `receiving_currency`) are preserved verbatim in PostgreSQL `NUMERIC` columns and Parquet metadata.
- Dataset-derived median cross-currency conversion ratios (`fx_table` in `hi_small_manifest.json`, anchored on `US Dollar = 1.0`, `Euro = 1.1718`, `UK Pound = 1.2917`, `Yen = 0.009488`, `Rupee = 0.013616`, `Bitcoin = 11,881.50`) normalize paid/received figures strictly into comparable analytical USD features (`log_amount_paid_usd`, `log_amount_recv_usd`, `fx_conversion_gap_ratio`).
- Arbitrary account identifiers (`from_account_id`, `to_account_id`) are **never** fed as numeric model inputs; only canonical keys (`{bank_code}:{account_raw}`) maintain stateful behavioural and graph dictionaries.

---

## 3. Temporal Partitions & Data Leakage Prevention

Strict `60% / 20% / 20%` chronological partitioning was established across `causal_order_index`:

| Partition | Total Transactions | Normal Transactions | Illicit Transactions | Cutoff Boundary (`UTC`) | Usage |
|---|---:|---:|---:|---|---|
| **Train (60%)** | `3,047,007` | `3,044,709` | `2,298` | `<= 2022-09-06T13:36:00+00:00` | Unsupervised scaler/encoder fit + One-Class normal sampling (`is_laundering == 0` only) |
| **Validation (20%)** | `1,015,669` | `1,014,587` | `1,082` | `2022-09-06T13:36:00+00:00` .. `2022-09-08T16:12:00+00:00` | Hyperparameter selection (`nu`, `gamma`), threshold & ranking calibration |
| **Test (20%)** | `1,015,669` | `1,013,872` | `1,797` | `> 2022-09-08T16:12:00+00:00` .. `2022-09-18T16:18:00+00:00` | Locked held-out evaluation + unseen typology testing + Supabase 100k operational slice |

**Leakage Controls Implemented:**
1. Ground-truth `is_laundering` never appears in feature lists (`TIER1_CATEGORICAL`, `TIER1_NUMERIC`, `TIER2_BEHAVIOUR_NUMERIC`, `TIER3_GRAPH_NUMERIC`).
2. Scikit-learn `ColumnTransformer` (`StandardScaler`, `SimpleImputer`, `OneHotEncoder(handle_unknown="ignore")`) is fitted strictly inside the training `Pipeline` using training-only normal subsamples (`<= 25,000` normal rows).
3. Validation and test rows never touch feature scalers, median fallback constants (`median_hist_usd = 979.2721`, `median_interarrival_secs = 60.0`), or training graph snapshots.
4. Automated temporal invariance tests verify causality (`backend/tests/test_ml_and_leakage.py` — `7` offline unit tests passed).
