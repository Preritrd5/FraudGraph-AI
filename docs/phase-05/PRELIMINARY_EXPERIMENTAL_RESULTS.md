# FraudGraph AI — Phase 5 Preliminary Experimental Results

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Artifact:** `data/processed/ml_experiments_summary.json`  
**Evaluation Splits:** Validation (`1,015,669` rows, `1,082` illicit), Held-Out Test (`1,015,669` rows, `1,797` illicit), & Unseen Typology Slices (`9` IBM AML Pattern Families)

---

## 1. Comprehensive Validation & Test Performance Matrix

### Validation Partition (`1,015,669` rows; `1,082` positives)

| Model | Val Precision | Val Recall | Val F1 | Val AP | Val FPR | Val ROC-AUC | TP | FP | TN | FN |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| OCSVM `tier1_tx` | `0.01163` | `0.00185` | `0.00319` | `0.00115` | `0.00017` | `0.51317` | `2` | `170` | `1,014,417` | `1,080` |
| OCSVM `tier2_behaviour` | `0.00161` | `0.03327` | `0.00307` | `0.00212` | `0.02203` | `0.68178` | `36` | `22,350` | `992,237` | `1,046` |
| OCSVM `tier3_graph` *(Active)* | `0.00137` | **`0.12477`** | `0.00270` | `0.00213` | `0.09728` | `0.74210` | `135` | `98,701` | `915,886` | `947` |
| Isolation Forest `tier3_graph` | `0.00592` | `0.00462` | `0.00519` | `0.00286` | `0.00083` | `0.80650` | `5` | `839` | `1,013,748` | `1,077` |
| LOF Novelty `tier3_graph` | `0.00286` | `0.10998` | **`0.00558`** | **`0.00341`** | `0.04086` | **`0.82805`** | `119` | `41,453` | `973,134` | `963` |

### Held-Out Test Partition (`1,015,669` rows; `1,797` positives)

| Model | Test P | Test R | Test F1 | Test AP | Test FPR | Test ROC-AUC | P@50 / P@100 / P@500 / P@1000 | TP | FP | TN | FN |
|---|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|
| OCSVM `tier1_tx` | `0.00000` | `0.00000` | `0.00000` | `0.00391` | `0.00009` | `0.63437` | `0.00 / 0.00 / 0.002 / 0.014` | `0` | `92` | `1,013,780` | `1,797` |
| OCSVM `tier2_behaviour` | `0.00144` | `0.02949` | `0.00274` | `0.00242` | `0.03628` | `0.61507` | `0.00 / 0.00 / 0.002 / 0.001` | `53` | `36,780` | `977,092` | `1,744` |
| OCSVM `tier3_graph` *(Active)* | `0.00134` | `0.07290` | `0.00263` | `0.00360` | `0.09625` | `0.74696` | `0.00 / 0.01 / 0.004 / 0.003` | `131` | `97,583` | `916,289` | `1,666` |
| Isolation Forest `tier3_graph` | `0.00000` | `0.00000` | `0.00000` | **`0.00526`** | `0.00034` | **`0.83336`** | `0.00 / 0.00 / 0.004 / 0.003` | `0` | `349` | `1,013,523` | `1,797` |
| LOF Novelty `tier3_graph` | **`0.00386`** | **`0.14469`** | **`0.00751`** | `0.00469` | `0.06625` | `0.79486` | `0.00 / 0.00 / 0.000 / 0.000` | `260` | `67,167` | `946,705` | `1,537` |

---

## 2. Unseen Laundering Typology Breakdown (`Test Split = 1,797 positives`)

| Typology Family | Test Count | OCSVM Tier 1 | OCSVM Tier 2 | OCSVM Tier 3 *(Active)* | Isolation Forest | LOF Novelty |
|---|---:|---:|---:|---:|---:|---:|
| `UNASSIGNED` | `458` | `0.00%` (`0`) | `11.57%` (`53`) | **`28.38%`** (`130`) | `0.00%` (`0`) | `22.05%` (`101`) |
| `GATHER-SCATTER` | `401` | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | **`33.42%`** (`134`) |
| `SCATTER-GATHER` | `252` | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | **`3.17%`** (`8`) |
| `STACK` | `140` | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | **`0.71%`** (`1`) |
| `FAN-OUT` | `140` | `0.00%` (`0`) | `0.00%` (`0`) | `0.71%` (`1`) | `0.00%` (`0`) | **`2.14%`** (`3`) |
| `FAN-IN` | `137` | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | **`5.11%`** (`7`) |
| `CYCLE` | `109` | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | **`1.83%`** (`2`) |
| `RANDOM` | `86` | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | **`2.33%`** (`2`) |
| `BIPARTITE` | `74` | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | `0.00%` (`0`) | **`2.70%`** (`2`) |

---

## 3. Kernel SHAP Explainability Feasibility Benchmark (`ml_experiments_summary.json`)

| Model | KernelExplainer Latency / Tx | Sync `<100ms` Viable? | Top Global SHAP Contributors |
|---|---:|---|---|
| OCSVM `tier1_tx` | `166.26 ms` | No (`async_on_demand`) | `payment_currency_bucket_Euro`, `payment_format_Reinvestment`, `dow_sin` |
| OCSVM `tier2_behaviour` | `389.41 ms` | No (`async_on_demand`) | `sender_tx_count_7d`, `sender_tx_count_1h`, `sender_unique_receivers_7d` |
| OCSVM `tier3_graph` *(Active)* | `850.54 ms` | No (`async_on_demand`) | `sender_tx_count_7d`, `receiver_hist_in_degree`, `shared_1hop_counterparties`, `receiver_hist_out_degree` |
| Isolation Forest `tier3_graph` | `110.09 ms` | No (`async_on_demand`) | `sender_currency_novelty`, `payment_currency_bucket_Euro`, `is_cross_bank` |
| LOF Novelty `tier3_graph` | `137.34 ms` | No (`async_on_demand`) | `hour_cos`, `receiver_hist_in_degree`, `receiver_hist_out_degree`, `log_amount_paid_usd` |
