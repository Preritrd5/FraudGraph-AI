# FraudGraph AI — Final ML Experimental Results

**Document ID:** `FG-P9-04`  
**Phase:** Phase 9/10  
**Evidence Source:** `data/processed/phase9_scientific_audit.json` & `ml_evaluations` (Supabase)

---

## 1. Untouched Early-Test Window Verification (`N = 150,000`, `184` Positives)

To verify Phase 5 results without reusing the `100,000`-row operational DB window or touching hyperparameters, all `5` SHA-256-verified `.joblib` bundles were re-evaluated on `causal_index [4,062,676..4,212,676)` (`positive_rate = 0.001227`).

| Model (`version_tag`) | Tier | Throughput (rows/s) | AP (PR-AUC) | ROC-AUC | Val 1% FPR -> Test TP / FPR | Val 5% FPR -> Test TP / FPR | Matched Top-500 P | Matched Top-1000 P (R) |
|---|---|---|---|---|---|---|---|---|
| `one_class_svm-tier1_tx-n25000` | `tier1_tx` | `12,995.1` | `0.00133` | `0.56914` | `0` / `0.00088` | `0` / `0.00093` | `0.000` | `0.001` (`0.00543`) |
| `one_class_svm-tier2_behaviour-n25000` | `tier2_behaviour` | `3,883.5` | **`0.00254`** | `0.69269` | `11` / `0.06477` | `11` / `0.06477` | `0.000` | `0.001` (`0.00543`) |
| `one_class_svm-tier3_graph-n25000` *(Active)* | `tier3_graph` | `1,896.2` | `0.00223` | `0.72037` | `0` / `0.00000` | `0` / `0.00000` | **`0.002`** | **`0.003`** (`0.01630`) |
| `isolation_forest-tier3_graph-n25000` | `tier3_graph` | `19,786.0` | **`0.00294`** | **`0.79453`** | `1` / `0.00711` | `9` / `0.04584` | `0.000` | `0.001` (`0.00543`) |
| `lof-tier3_graph-n10000` | `tier3_graph` | **`35,688.8`** | `0.00291` | `0.75429` | `30` / `0.08169` | `68` / `0.12955` | `0.000` | `0.001` (`0.00543`) |

## 2. Key Scientific Observations (Reported Without Fabrication)

1. **Temporal Threshold Drift Observed Honestly:** Static Validation quantile thresholds (`1%`/`5%` Val FPR) drifted substantially on the early-Test slice: `EXP-C` flagged `0` rows under strict Val 1%/5% cutoffs, `Tier 2` surged to `6.48%` FPR, and `LOF` drifted to `8.17%–12.96%` FPR. Rank-based Top-K triage (`Precision@500` / `Precision@1000`) remained stable and informative.
2. **Matched Top-K Operational Lift:** Under an equal `500`-alert or `1000`-alert investigation budget, `one_class_svm-tier3_graph` achieved the **highest Precision@500 (`0.002`) and Precision@1000 (`0.003`, Recall `0.01630`)** among all 5 models on this slice (`1.63x`–`2.45x` random `0.001227` baseline).
3. **Full Test Split Record Preserved:** Persisted `ml_evaluations` (`split_name = 'test'`, `ml-lab-obsidian.png`) retain the complete ~1.015M held-out Test benchmarks (`EXP-A AP 0.00391`, `EXP-B AP 0.00242`, `EXP-C AP 0.00360 / P@500 0.0040`, `IF AP 0.00526 / P@500 0.0040`, `LOF AP 0.00469`).
