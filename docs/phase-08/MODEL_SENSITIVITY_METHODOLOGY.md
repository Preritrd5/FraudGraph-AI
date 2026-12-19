# FraudGraph AI — Phase 8 Model Sensitivity Methodology

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Implementation:** `compute_local_perturbation_sensitivity()` in `backend/app/ml/xai_foundations.py`

---

## 1. Local Reference & Domain-Grouped Perturbation Mechanics

Unlike raw z-scores (which ignore how the One-Class SVM RBF boundary weighs correlated variables), `compute_local_perturbation_sensitivity()` executes batched forward passes on the exact persisted Scikit-learn `Pipeline`:
1. **Single-Feature Numeric References:** Holds all other attributes fixed and sets each numeric feature to its **Train normal median (`p50`)** (snapping binary indicators to `0/1` to prevent impossible fractional flag artifacts).
2. **Categorical Constraints:** Evaluates `payment_format` and `payment_currency_bucket` against their **Train normal mode** category without generating invalid one-hot mixtures.
3. **Coherent Domain Groups (`DOMAIN_GROUPS`):** Evaluates correlated blocks jointly (`velocity_burst_group`, `amount_scale_group`, `sender_degree_group`, `receiver_degree_group`) to capture non-linear joint interaction effects across the RBF kernel.

---

## 2. Score Convention & Mathematical Honesty

- Computes exact signed delta `anomaly_delta_vs_median = baseline_anomaly_score - perturbed_anomaly_score`, classifying `"increases_anomaly"` (`> 0`) vs `"reduces_anomaly"` (`< 0`).
- **Explicit Non-Additivity Disclosure:** Because RBF SVM boundaries are non-linear, individual deltas do **not** sum to `baseline_score - reference_score` and are never normalized into misleading `% importance` numbers.
- **Reproducibility:** Tested identically across repeated runs in `test_ocsvm_sensitivity_and_kernel_shap_reproducibility` (`100%` deterministic outputs + computation ms recorded).
