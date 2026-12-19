# FraudGraph AI — Data Integrity & Leakage Audit

**Document ID:** `FG-P9-03`  
**Phase:** Phase 9/10  
**Script Verified:** `scripts/run_phase9_ml_audit.py` -> `data/processed/phase9_scientific_audit.json`

---

## 1. Dataset Lineage & Split Integrity (`5,078,345` Rows)

Verified programmatically against the full compiled `hi_small_features.parquet`:

- **Total rows verified:** `5,078,345`
- **`causal_index` monotonic strictly increasing:** `true` (`0` ordering inversions)
- **`ts_sec` non-decreasing (`causal_order_monotonic` / `tx_epoch_non_decreasing`):** `true`
- **Chronological Partition Boundaries (epoch seconds):**
  - `train_max_epoch = 1662471360` <= `val_min_epoch = 1662471360` (boundary ties ordered strictly by `causal_index`)
  - `val_max_epoch = 1662653520` <= `test_min_epoch = 1662653520`
  - **Zero overlap across Train -> Validation -> Test causal indices.**

## 2. Leakage Control Matrix

| Control Rule | Verification Method | Result |
|---|---|---|
| **Target Exclusion (`Is Laundering`)** | Verified `is_laundering` absent from `tier1_tx`, `tier2_behaviour`, `tier3_graph` schemas & runtime matrix (`target_excluded_from_features: true`, `test_target_labels_excluded_from_all_feature_tiers`) | **PASS** |
| **Causal Feature Extraction (`< t`)** | Audited `CausalFeatureState` in `backend/app/ml/features.py` via unit test injecting future bursts (`test_strict_temporal_leakage_isolation`) — historical vector at `t_1` changes by `0.0` | **PASS** |
| **Self-Loop Topology Exclusion** | Confirmed self-loops (`From == To`) tracked in node attributes only and excluded from `NetworkX MultiDiGraph` topology edges (`test_multigraph_edge_preservation_and_bounded_exploration`) | **PASS** |
| **Train-Only FX & Normal Scaler Fitting** | Verified FX lookup medians & `RobustScaler`/`OneHotEncoder` fitted strictly on normal-only Training split (`test_train_only_fx_and_stratified_normal_selection`) | **PASS** |
| **Untouched Early-Test Verification** | Audited all 5 frozen models on an untouched `150,000`-row window (`causal_index [4,062,676..4,212,676)`, `184` positives `0.001227`), strictly **disjoint from the `100,000`-row Supabase operational slice** (`disjoint_from_operational_db_slice: true`). | **PASS** |
| **Causal XAI Historical Cutoff** | Fixed `BUG-P9-01` in `explanation_service.py` so Layer 3 graph context passes `end_ts=cutoff_ts.isoformat()` to `query_subgraph`, preventing future edges from leaking into historical explanations | **PASS** |
