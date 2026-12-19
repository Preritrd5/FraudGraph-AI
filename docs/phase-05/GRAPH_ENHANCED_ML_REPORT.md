# FraudGraph AI — Phase 5 Graph-Enhanced ML Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Comparison Scope:** Ablation Study Across `EXP-A` (`tier1_tx`), `EXP-B` (`tier2_behaviour`), and `EXP-C` (`tier3_graph`) One-Class SVM Models

---

## 1. Controlled Feature-Tier Ablation Setup

To test scientifically whether causal behavioural and NetworkX graph features improve One-Class SVM anomaly discrimination over transaction-only features—without leaking future topology or inflating model claims—all three OCSVM models were trained and evaluated under an identical temporal data protocol:
- **Training Split (`<= 2022-09-06T13:36:00Z`):** `25,000` chronologically sampled `is_laundering == 0` rows per model.
- **Validation Split (`1,015,669` rows, `1,082` illicit):** Used exclusively for `(nu, gamma)` grid search.
- **Locked Test Split (`1,015,669` rows, `1,797` illicit):** Held out until final scoring.

---

## 2. Empirical Results: Tier 1 vs Tier 2 vs Tier 3

| Metric | `EXP-A` (Tx Only) | `EXP-B` (+ Behaviour) | `EXP-C` (+ Graph, Active) | Observed Impact (`C` vs `A`) |
|---|---:|---:|---:|---|
| Validation Average Precision | `0.00115` | `0.00212` | **`0.00213`** | **`+85.2%`** relative Val AP improvement |
| Validation Recall (@ threshold) | `0.00185` (`2` TP) | `0.03327` (`36` TP) | **`0.12477`** (`135` TP) | Substantially broader boundary recall |
| Validation ROC-AUC (continuous) | `0.51317` | `0.68178` | **`0.74210`** | **`+0.2289`** continuous ROC separation |
| Test Average Precision | **`0.00391`** | `0.00242` | `0.00360` | Slightly lower Test AP than Tx-only (`-0.00031`), higher ROC-AUC |
| Test Recall (@ threshold) | `0.00000` (`0` TP) | `0.02949` (`53` TP) | **`0.07290`** (`131` TP) | `EXP-C` captures `131` vs `0` illicit transfers |
| Test False Positive Rate | `0.00009` | `0.03628` | `0.09625` | Wider operational recall incurred higher alert volume |
| Test ROC-AUC (continuous) | `0.63437` | `0.61507` | **`0.74696`** | **`+0.1126`** ranking improvement over Tier 1 |
| Test Precision@100 / @1000 | `0.000 / 0.014` | `0.000 / 0.001` | `0.010 / 0.003` | Mixed tail concentration depending on cut point |

---

## 3. Honest Scientific Assessment & Unseen Typology Findings

In strict adherence to empirical integrity, Graph-Enhanced One-Class SVM (`EXP-C`) is **not** claimed to dominate on every metric:
1. **Where Graph Features Genuinely Helped:** Continuous anomaly ranking improved dramatically on both Validation (`0.51317 -> 0.74210` ROC-AUC) and Test (`0.63437 -> 0.74696` ROC-AUC), and threshold recall rose from `0` detected laundering records (`EXP-A`) to `131` (`EXP-C`), including initial detection on `UNASSIGNED` (`28.38%`, `130/458`) and `FAN-OUT` (`1/140`). Kernel SHAP analysis on `EXP-C` directly confirmed that genuine structural graph features ranked among top drivers (`receiver_hist_in_degree`, `shared_1hop_counterparties`, `receiver_hist_out_degree`, `sender_hist_out_degree`).
2. **Where Limitations Persist:** Multi-hop cyclic patterns (`CYCLE`, `STACK`, `BIPARTITE`, `GATHER-SCATTER`) still received `0%` threshold recall under default OCSVM `nu=0.03` on single-edge vectors (whereas local density `LOF` caught `33.42%` of `GATHER-SCATTER`), and `EXP-C` incurred a `9.625%` Test FPR. These measurements motivate Phase 7 visual cluster triage and human-assisted risk thresholding rather than treating OCSVM binary output as standalone truth.
