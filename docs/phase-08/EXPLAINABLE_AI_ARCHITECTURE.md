# FraudGraph AI — Phase 8 Explainable AI Architecture

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Backend Modules:** `backend/app/ml/xai_foundations.py`, `backend/app/services/explanation_service.py`  
**Frontend Component:** `frontend/src/components/xai/ExplainabilityWorkbench.tsx`  
**PostgreSQL Registry:** `public.prediction_explanations` (unique on `(prediction_id, methodology, explanation_version)`)

---

## 1. Three-Layer Evidence Separation Design

FraudGraph AI strictly enforces separation between three distinct evidentiary disciplines so investigators never confuse statistical rarity, One-Class SVM boundary sensitivity, and graph connectivity:

1. **Layer 1 — Statistical Feature Deviations (`statistical_evidence`):**
   - Compares observed transaction/behavioural/graph feature values solely against persisted **Train Normal Baseline (`is_laundering == 0`, `<= 2022-09-06T13:36:00Z`)** mean, median, IQR, and 95th percentile distributions.
   - Reports exact units (`log1p(USD)`, `tx count (1h)`, etc.), reference sample count, and explicit availability flags (`available`, `cold_start_prior_fallback`, `zero_variance_reference`, `missing_imputed`).
2. **Layer 2 — Model-Specific OCSVM Sensitivity & Conditional KernelSHAP (`model_sensitivity_evidence`, `shap_evidence`):**
   - Evaluates genuine score delta around the original persisted prediction using its exact original `model_id` and fitted `ColumnTransformer` + `OneClassSVM` artifact.
   - Never swaps newer active models onto older predictions silently.
3. **Layer 3 — Causal Historical Graph Evidence (`graph_evidence`):**
   - Extracts bounded 1-hop NetworkX `MultiDiGraph` neighbors strictly up to `original tx_timestamp` (`causal_order`), reporting PageRank, community ID, degrees, associated flagged flows, and truncation status.

---

## 2. Deterministic Behavioural Narrative & Interpretation Boundaries

- `compute_behavioural_explanation()` uses deterministic feature-traceable templates tied cleanly to observed counters (`sender_tx_count_1h`, `sender_amt_zscore_hist`, `is_new_counterparty`, `sender_format_novelty`).
- **No LLM Substitution:** Zero external generative AI prompts substitute for model inference or mathematical explanations.
- **No Probability Fabrication:** `calibrated_probability` remains `null` (`Null (One-Class)` in UI); risk index (`0–100`) is labeled strictly as empirical severity ranking rather than fraud likelihood.
