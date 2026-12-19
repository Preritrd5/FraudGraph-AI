# FraudGraph AI — Comparative Algorithm Benchmarks

**Document ID:** `FG-P9-06`  
**Phase:** Phase 9/10  
**Algorithms Evaluated:** `OneClassSVM` (Core) vs `IsolationForest` & `LocalOutlierFactor(novelty=True)` (Benchmarks) on `tier3_graph`

---

## 1. Benchmark Comparison Summary

| Metric | One-Class SVM (`EXP-C`) | Isolation Forest | LOF (`novelty=True`) |
|---|---|---|---|
| **Train Normal Budget ($N$)** | `25,000` (`seed=42`) | `25,000` (`seed=42`) | `10,000` (`seed=42`) |
| **Persisted Full-Test AP (from ML Lab UI)** | `0.00360` | `0.00526` | `0.00469` |
| **Persisted Full-Test P@500** | `0.0040` | `0.0040` | `0.0000` |
| **Untouched 150k Window AP** | `0.00223` | `0.00294` | `0.00291` |
| **Untouched 150k Window ROC-AUC** | `0.72037` | `0.79453` | `0.75429` |
| **Untouched 150k Matched Top-500 P** | **`0.002`** | `0.000` | `0.000` |
| **Untouched 150k Matched Top-1000 P** | **`0.003`** | `0.001` | `0.001` |
| **Batch Inference Throughput** | `1,896.2 rows/s` | `19,786.0 rows/s` | **`35,688.8 rows/s`** |
| **KernelSHAP Mean Cost (Phase 5)** | `850.54 ms/tx` | `462.66 ms/tx` | `110.09 ms/tx` |

## 2. Role Justification

- **Prescribed Core (`OneClassSVM`):** Produces smooth RBF geometric decision margins (`raw_anomaly_score`) amenable to perturbation sensitivity analysis and boundary uncertainty checks (`|f(x)| < epsilon`), and achieved highest Top-500/Top-1000 concentration on the untouched holdout slice.
- **Comparative Benchmarks (`IsolationForest` & `LOF`):** Superior global AP (`0.00526` / `0.00469` full test) and ~10x–19x higher batch scoring throughput, though LOF displayed high Val-to-Test calibration instability (`12.96%` FPR under Val-5% cutoff).
- Both benchmarks remain selectable and promotable via the ML Laboratory UI (`ml-lab-obsidian.png`).
