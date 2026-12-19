# FraudGraph AI — Graph-Enhanced Model Comparison (Ablation Study)

**Document ID:** `FG-P9-05`  
**Phase:** Phase 9/10  
**Scope:** One-Class SVM `EXP-A (Tier 1)` vs `EXP-B (Tier 2)` vs `EXP-C (Tier 3 Graph-Enhanced)`

---

## 1. 200-Resample Time-Block Bootstrap Confidence Intervals

To avoid overclaiming based on a single point estimate on imbalanced sequential data (`184` positives in `150,000` contiguous early-Test rows), we executed a **200-resample time-block bootstrap** in `scripts/run_phase9_ml_audit.py`:

| Comparison Contrast | Metric | Mean Delta | 95% Bootstrap CI | Statistical Verdict |
|---|---|---|---|---|
| **EXP-C (`tier3_graph`) minus EXP-A (`tier1_tx`)** | **ROC-AUC** | **`+0.15266`** | `[+0.10206, +0.20072]` | **Statistically significant improvement** ($p < 0.05$; CI excludes 0) |
| **EXP-C (`tier3_graph`) minus EXP-A (`tier1_tx`)** | **AP (PR-AUC)** | **`+0.00090`** | `[+0.00051, +0.00129]` | **Statistically significant improvement** ($+67.7\%$ relative vs `0.00133`) |
| **EXP-C (`tier3_graph`) minus EXP-B (`tier2_behaviour`)** | **ROC-AUC** | `+0.02695` | `[-0.02221, +0.08042]` | **Positive mean lift, non-conclusive** (95% CI spans `0`) |

## 2. Engineering Trade-Offs & Honest Interpretation

- Adding causal behavioural history (`Tier 2`) and structural network topology (`Tier 3`) reliably lifts One-Class SVM global ranking (`ROC-AUC: 0.56914 -> 0.69269 -> 0.72037`) above transaction-only baseline (`EXP-A`), and improves Top-K investigative precision (`P@500: 0.000 -> 0.002`, `P@1000: 0.001 -> 0.003`).
- However, `EXP-C` vs `EXP-B` confidence intervals overlap zero on this window, and RBF `OneClassSVM` throughput drops from `12,995.1 rows/s` (`Tier 1`, fewer support vectors/features) to `1,896.2 rows/s` (`Tier 3`), underscoring why FraudGraph AI pairs ML scoring with bounded NetworkX graph clustering (`FR-B05`) and human-in-the-loop triage (`FR-E11`) rather than treating any single unsupervised score as decisive.
