# FraudGraph AI — Explainable AI Scientific Audit

**Document ID:** `FG-P9-09`  
**Phase:** Phase 9/10

---

## 1. Three-Layer Separation Verification

Audited both `backend/app/services/explanation_service.py` / `xai_foundations.py` and `frontend/src/components/xai/ExplainabilityWorkbench.tsx` (`alerts-xai-obsidian.png`):

1. **Layer 1 — Statistical Feature Deviations:** Reports observed feature value vs normal-training baseline (`n = 25,000 normal ref`), z-score, median/IQR/percentile context, unit, and missing/cold-start/zero-variance status (`test_statistical_deviations_handles_cold_start_and_zero_variance` PASSED). Explicitly discloses: *"Large z-scores indicate distributional rarity, NOT causal model importance or fraud proof."*
2. **Layer 2 — Model-Specific Attribution (`OneClassSVM` Perturbation + Conditional `KernelExplainer`):**
   - Perturbs individual scaled/raw features back to normal training reference to compute exact `decision_function` shifts (`test_ocsvm_sensitivity_and_kernel_shap_reproducibility` PASSED).
   - Conditional `KernelSHAP` executes on explicit user request (`Run KernelSHAP` / `Queue Job`) with `shap.kmeans` background (`K <= 30`), logging exact runtime and parameters (`850.54 ms/tx` benchmarked in Phase 5).
3. **Layer 3 — Graph & Behavioural Context (Causal Cutoff Fixed in `BUG-P9-01`):**
   - Queries bounded 1-hop neighbourhood capped strictly at `end_ts = cutoff_ts.isoformat()` (`query_subgraph`), preserving chronological causal validity.
   - Surface ATO check strictly as *Behavioural Shift Proxy* with mandatory telemetry disclaimer (`test_behavioural_explanation_never_claims_account_takeover_without_auth_telemetry` PASSED).

## 2. Model Provenance & Probability Honesty

- Explanations bind strictly to the **original `model_id` and `version_tag` stored on the prediction** (`prediction_explanations`), never swapping in a newer model silently.
- Live E2E test (`test_phase9_live_e2e_security.py`) and UI (`alerts-xai-obsidian.png`) confirm `calibrated_probability = null` (`Null (One-Class)`) and visible `"Not a Calibrated Fraud Probability"` badge.
- Static codebase scan verifies **zero LLM API calls** inside detection or XAI attribution pipelines.
