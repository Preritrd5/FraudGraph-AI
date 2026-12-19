# FraudGraph AI — Phase 5 Risk Scoring Methodology

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Modules:** `backend/app/ml/trainer.py`, `backend/app/services/replay_service.py`

---

## 1. Strict Separation of Anomaly Score, Risk Score, and Probability

Per core architectural requirements, FraudGraph AI strictly prohibits presenting raw SVM decision margins or normalized `0–100` risk scores as calibrated fraud probabilities:

1. **Raw Model Anomaly Score (`anomaly_score`):**
   - Computed directly from the fitted Scikit-learn estimator: `-estimator.decision_function(X)`.
   - Unbounded continuous scalar (`< 0` inside learned normal region, `> 0` outside boundary). Not a probability.
2. **Monotonic Empirical Risk Score (`risk_score` in `[0.0, 100.0]`):**
   - Computed from the validation empirical cumulative distribution (persisted quantile calibration anchor inside the `.joblib` bundle) combined with bounded rule/graph context adjustments during scoring: monotonic indicator ranking relative abnormality against the validation reference population (`0` = routine, `100` = extreme tail).
   - Used strictly as an investigative triage index and explicitly labeled in UI copy and documentation as **not a calibrated probability of fraud**.
3. **Why Calibrated Probabilities Are Omitted for Pure One-Class Classifiers:**
   - Unsupervised / normal-only One-Class SVM models optimize a boundary separating normal density from the origin without training against calibrated class priors in unsupervised mode; converting distance margins via Platt scaling without supervised retraining would misrepresent class posteriors under `0.10%` base rate.

---

## 2. Deterministic Risk Tiers & Alert Thresholding

Persisted in PostgreSQL `transaction_predictions` and `financial_accounts`:

| Risk Score Range | Tier Label (`risk_tier`) | Operational Treatment |
|---|---|---|
| `[0, 35)` | `Low` | Logged for historical ledger completeness; no alert generated |
| `[35, 65)` | `Medium` | Tracked on account trajectory; reviewable in queue |
| `[65, 85)` | `High` | Generates `suspicious_alerts` record (`High` severity) |
| `[85, 100]` | `Critical` | Generates priority `suspicious_alerts` record (`Critical` severity) and elevates account `is_high_risk = true` |

During live scoring of the `100,000`-row held-out operational slice using promoted `EXP-C`:
- **Scored transactions:** `100,000` (`reused_predictions` idempotent upsert).
- **Generated alerts (`suspicious_alerts`):** `10,454`.
- **Promoted High/Critical accounts:** `15`.

---

## 3. Account-Level Risk Aggregation & Statistical Attribution

Account risk in `financial_accounts` aggregates max/rolling weighted recent transaction risk alongside incoming/outgoing flagged counts (`flagged_tx_count`), total volume, and historical degree — cleanly separating **statistical z-score deviations** (`deviation_factors` saved alongside prediction metadata) from **Kernel SHAP model attributions** (`/api/v1/predictions/{id}/explain`, computed asynchronously in Phase 8 / XAI pipeline).
