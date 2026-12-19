# FraudGraph AI — Phase 5 Performance Benchmark Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Artifacts:** `data/processed/scalability_benchmark.json`, `data/processed/ml_experiments_summary.json`

---

## 1. One-Class SVM Training Scalability (`tier3_graph` Feature Tier)

To determine a practical training subsample ceiling that balances RBF kernel complexity ($O(N_{\text{train}}^2 \cdot d)$) against representation density, One-Class SVM was benchmarked empirically across increasing normal training sample counts from the training split:

| Normal Sample Size ($N$) | Fit Runtime (s) | Peak Memory (MiB) | Support Vectors | Artifact Size (Bytes) | Val AP | Val Recall | Single-Tx P50 | Single-Tx P95 |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `5,000` | `0.850` | `5.90` | `160` | `16,218` | `0.00195` | `0.03604` | `9.73 ms` | `11.72 ms` |
| `10,000` | `0.880` | `8.20` | `306` | `26,613` | `0.00189` | `0.03420` | `9.68 ms` | `11.24 ms` |
| `25,000` *(Selected)* | `3.785` | `20.45` | `758` | `59,090` | **`0.00201`** | **`0.03789`** | `9.98 ms` | `12.07 ms` |
| `49,999` | `16.538` | `40.86` | `1,510` | `109,155` | `0.00201` | `0.03789` | `10.00 ms` | `11.87 ms` |

**Benchmark Conclusion:** Scaling from `25,000` to `49,999` normal samples increased single-fit runtime `4.37x` (`3.785s -> 16.538s`) and doubled support vector storage (`758 -> 1,510`) while delivering `0.00000` change in Validation Average Precision (`0.00201` -> `0.00201`) and Recall (`0.03789` -> `0.03789`). Therefore `25,000` normal samples per model was adopted for `EXP-A` .. `EXP-C`.

---

## 2. End-to-End Pipeline & Cloud Persistence Timings

| Pipeline Stage | Verified Measurement | Notes |
|---|---|---|
| Full `5,078,345`-row Parquet Compilation (`Tier 1–3`) | `1,160.97 s` (`~4,374 rows/s`) | Amortized $O(1)$ deques + sparse PageRank + bounded 40k-edge communities |
| Live `EXP-C` Active Single-Tx Inference (`tier3_graph`) | `7.4777 ms` p50 (`9.9476 ms` p95) | Sub-`10ms` online scoring capacity |
| `EXP-C` Kernel SHAP Explanation (`nsamples=100`, `bg=25`) | `850.54 ms / tx` | Proves synchronous per-transaction SHAP is non-viable; offloaded asynchronously |
| Supabase Operational Slice Total Storage Footprint | `266.16 MiB` (`279,090,867` B) | Fits within Free Tier `500 MiB` cap (`100k` tx + `77,839` accts + `100k` predictions + `10,454` alerts) |
