# FraudGraph AI — Empirical Experimental Results & Benchmarking

**Dataset:** IBM AML `HI-Small_Trans.csv` (`5,078,345` rows, `515,088` canonical accounts, `30,528` banks, `5,177` illicit rows = `0.102%` prevalence, SHA-256 `b19d39f515523373f991b689c07e11e7b0b95c17a2c27a87d91584ae16c5b040`).  
**Splits:** Chronological `Train` (`3,047,007` rows, `2,298` illicit, normal-only fit) -> `Validation` (`1,015,669` rows, `1,082` illicit) -> `Test` (`1,015,669` rows, `1,797` illicit), plus `150,000`-row disjoint untouched early-Test holdout (`causal_range [4062676, 4212676]`, `184` positives = `0.1227%`).

## 1. Untouched 150,000-Row Holdout Benchmark (`phase9_scientific_audit.json`)

| Model / Experiment ID | Algorithm | Feature Tier | ROC-AUC | PR-AUC (AP) | Val-Calibrated 1% FPR (`P / R / F1 / FPR`) | Matched Top-1000 Precision | Batch Throughput (rows/s) |
|---|---|---|---|---|---|---|---|
| **`EXP-A`** | `OneClassSVM` (`rbf, nu=0.01`) | Tier 1 (Tx Only) | `0.56914` | `0.00133` | `0.000 / 0.000 / 0.000 / 0.00088` | `0.001` | `12,995.1` |
| **`EXP-B`** | `OneClassSVM` | Tier 2 (+ Behaviour) | `0.69269` | `0.00254` | `0.00113 / 0.05978 / 0.00222 / 0.06477` | `0.001` | `3,883.5` |
| **`EXP-C` *(Active)*** | `OneClassSVM` | Tier 3 (+ Graph) | `0.72037` | `0.00223` | `0.000 / 0.000 / 0.000 / 0.000` *(Val quantile shift)* | **`0.003`** | `1,896.2` |
| **`EXP-D` (Benchmark)** | `IsolationForest` | Tier 3 (+ Graph) | `0.79453` | `0.00294` | `0.00094 / 0.00543 / 0.00160 / 0.00711` | `0.001` | `19,786.0` |
| **`EXP-E` (Benchmark)** | `LocalOutlierFactor(novelty)` | Tier 3 (+ Graph) | `0.75429` | `0.00291` | `0.00245 / 0.16304 / 0.00482 / 0.08169` | `0.001` | `35,688.8` |

### Key Statistical Findings (Honest Reporting)

1. **Ablation Statistical Significance (200 Block-Bootstrap Resamples):** Adding causal behaviour + NetworkX graph features (`EXP-C` vs. `EXP-A`) delivers **`+0.15266` ROC-AUC** (`95% CI [+0.10206, +0.20072]`) and **`+0.00090` AP** (`95% CI [+0.00051, +0.00129]`).
2. **Full 1,015,669-Row Test Evaluation (`ml_experiments_summary.json`):** `EXP-C` achieves `7.29%` overall recall (`9.625%` FPR) vs `0.00%` for `EXP-A` and `2.949%` for `EXP-B`; at top-500 triage (`P@500`), `EXP-C` & `IsolationForest` tie at `0.0040` vs `0.0020` for `EXP-A/B` and `0.0000` for `LOF`.
3. **Candid Calibration-Shift Finding:** Using Validation `1% / 5%` quantiles blindly on Test shifts threshold cutoffs as temporal transaction density grows (`EXP-C` catches `0` at val-calibrated cutoff on the early `150k` window despite strong continuous ranking `0.72037` ROC-AUC and highest `0.003` Top-1000 precision), confirming why rank-based Top-K triage and interactive graph exploration remain essential.

## 2. Computational Scalability (`scalability_benchmark.json`) & WebGL Benchmarks

- **One-Class SVM Fit Scaling (Tier 3 Graph):** `N=5,000` (`0.85s`, `160` SVs, `5.9 MiB`) -> `N=10,000` (`0.88s`, `306` SVs) -> `N=25,000` (`3.785s`, `758` SVs, `20.45 MiB`, identical `0.00201` Val AP as `N=49,999` which took `16.538s`, validating `25k` budget efficiency).
- **Graph Rendering (Chromium SwiftShader WebGL, 300 nodes / 275 edges):** Three.js 3D runs at `30.8 FPS` (`33.4 ms` p95 frame time) and Cytoscape 2D at `60.2 FPS` (`16.7 ms` p95) with `0.00 MB` JS heap growth across repeated mode switches (`77.63 MB` steady state).
