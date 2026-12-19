# FraudGraph AI — Phase 8 SHAP Feasibility Report

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Library:** `shap==0.54.1` (`KernelExplainer`)  
**Empirical Evidence:** `data/processed/ml_experiments_summary.json` (Phase 5) & `compute_single_tx_kernel_shap()` (`backend/app/ml/xai_foundations.py`)

---

## 1. Empirical Feasibility Evaluation Results

| Algorithm / Tier | Measured KernelSHAP Latency / Tx | Synchronous `<100ms` Viable? | Decision Adopted |
|---|---:|---|---|
| OCSVM `tier1_tx` | `166.26 ms` | No | Conditional on-demand |
| OCSVM `tier2_behaviour` | `389.41 ms` | No | On-demand / async job |
| **OCSVM `tier3_graph` *(Active)*** | **`850.54 ms`** | **No** | **Async / explicit on-demand only (`async_job=true`)** |
| Isolation Forest `tier3_graph` | `110.09 ms` | No | On-demand / async job |
| LOF `tier3_graph` | `137.34 ms` | No | On-demand / async job |

---

## 2. Scientific Trade-Offs & Conditional Integration

1. **Why Asynchronous / On-Demand Integration Instead of Inline Block Scoring:** Scoring `100,000` operational slice rows sequentially with KernelSHAP at `850.54 ms/tx` would require `~23.6` compute hours. Therefore default transaction ingestion and `/alerts` drawer loading render sub-`15ms` statistical deviations + local OCSVM sensitivity immediately, while investigators trigger conditional KernelSHAP cleanly via **"Run KernelSHAP"** (`nsamples=80`) or **"Queue Job"** (`background_jobs.job_type = 'shap_explanation'`).
2. **Independence Assumption Caveat:** Model-agnostic `KernelExplainer` perturbs transformed features independently across a synthetic `15`-point Train quantile background reference—potentially sampling impossible correlations between `sender_tx_count_1h` and `sender_tx_count_7d`. The UI displays SHAP strictly alongside local sensitivity with this limitation disclosed.
3. **Unit Verification:** Reproducibility & execution verified in `test_ocsvm_sensitivity_and_kernel_shap_reproducibility`.
