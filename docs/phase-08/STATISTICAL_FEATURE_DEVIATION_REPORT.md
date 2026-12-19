# FraudGraph AI — Phase 8 Statistical Feature Deviation Report

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Implementation:** `compute_statistical_deviations()` & `build_reference_statistics()` in `backend/app/ml/xai_foundations.py`

---

## 1. Reference Distributions & Dual Metric Computation

Reference distributions are extracted **exclusively from normal training rows** inside `Trainer` and serialized inside each `.joblib` `TrainedModelBundle`:
- Mean, population standard deviation (`std` floored at `1e-4`), 25th percentile (`p25`), median (`p50`), 75th percentile (`p75`), `iqr`, and 95th percentile (`p95`) alongside `reference_sample_size` and categorical mode probabilities.
- Computes both parametric `z_score = (x - mean) / std` and IQR-scaled `robust_z = (x - median) / max(iqr / 1.349, 1e-4)` for resilience against heavy-tailed USD transfers.

---

## 2. Edge-Case & Data Quality Handling (Verified by Unit Tests)

| Condition | Handled Status Flag (`data_availability`) | Protective Behavior |
|---|---|---|
| Cold-start sender (`sender_is_cold_start >= 0.5`) | `cold_start_prior_fallback` | Flags historical amount/inter-arrival priors and surfaces explicit UI caveat |
| Zero-variance feature (`raw_std < 1e-9`) | `zero_variance_reference` | Forces `z = 0.0` cleanly without division blow-up |
| Missing / non-finite attribute | `missing_imputed` | Avoids artificial extreme deviation spikes |
| Cross-currency transfer (`is_cross_currency == 1`) | `available` + caveat | Compares normalized `log1p(USD)` scale while warning FX ratios come from dataset reference rates |

Verified cleanly in `backend/tests/test_phase8_xai_and_cases.py::test_statistical_deviations_handles_cold_start_and_zero_variance`.
