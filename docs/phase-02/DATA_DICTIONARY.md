# FraudGraph AI — Data Dictionary

**Document ID:** `FG-P2-DOC-03`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  

---

## 1. Raw Dataset Dictionary (`HI-Small_Trans.csv` & `HI-Small_Patterns.txt`)

### 1.1 Transaction Table (`HI-Small_Trans.csv`)

| # | Source Column | Normalized Pipeline Name | Raw Type | Canonical Format / Constraints | Domain Description |
|---|---|---|---|---|---|
| 0 | `Timestamp` | `tx_timestamp` | String | `TIMESTAMPTZ` (parsed `%Y/%m/%d %H:%M`, assumed UTC for deterministic ordering) | Minute-resolution transaction timestamp |
| 1 | `From Bank` | `from_bank_code` | String | Non-empty zero-padded bank code | Originating financial institution code |
| 2 | `Account` | `from_account_raw` | String | Hex/alphanumeric identifier | Originating account string within `From Bank` |
| 3 | `To Bank` | `to_bank_code` | String | Non-empty zero-padded bank code | Beneficiary financial institution code |
| 4 | `Account` (`Account.1`) | `to_account_raw` | String | Hex/alphanumeric identifier | Beneficiary account string within `To Bank` |
| 5 | `Amount Received` | `amount_received` | Float | `NUMERIC(18, 4) > 0` | Nominal monetary units credited to destination |
| 6 | `Receiving Currency` | `receiving_currency` | String | Canonical currency label (`US Dollar`, `Euro`, etc.) | Currency of `amount_received` |
| 7 | `Amount Paid` | `amount_paid` | Float | `NUMERIC(18, 4) > 0` | Nominal monetary units debited from originator |
| 8 | `Payment Currency` | `payment_currency` | String | Canonical currency label | Currency of `amount_paid` |
| 9 | `Payment Format` | `payment_format` | String | Enum/text (`ACH`, `Wire`, `Cheque`, `Credit Card`, `Cash`, `Bitcoin`, `Reinvestment`) | Transfer rail / payment instrument |
| 10 | `Is Laundering` | `is_laundering` | Integer (`0`/`1`) | `BOOLEAN` / `SMALLINT` (`NULL` permitted for unlabeled custom live transactions) | Ground-truth AML indicator (evaluation & normal-training filter only) |

### 1.2 Pattern Log (`HI-Small_Patterns.txt`)

| Element | Format | Analytical Use |
|---|---|---|
| Pattern Header | `BEGIN LAUNDERING ATTEMPT - <TYPOLOGY>: <DETAILS>` | Extracts laundering pattern typology (`FAN-OUT`, `FAN-IN`, `CYCLE`, `SCATTER-GATHER`, `BIPARTITE`, `STACK`, `RANDOM`) for unseen-anomaly validation (`FR-A04`, `MLR-11`) |
| Pattern Body | Identical 11-column CSV lines | Maps individual illicit transactions to multi-hop pattern group IDs during offline ML research |
| Pattern Footer | `END LAUNDERING ATTEMPT - <TYPOLOGY>` | Delimits pattern boundary |

---

## 2. Canonical Derived Identifiers & Normalized Fields

| Field Name | Derivation Formula | Purpose |
|---|---|---|
| `canonical_from_account` | `"{from_bank_code}:{from_account_raw}"` | Collision-free sender node key across institutions |
| `canonical_to_account` | `"{to_bank_code}:{to_account_raw}"` | Collision-free receiver node key across institutions |
| `source_row_index` | 0-based line index in raw ingested CSV | Deterministic tie-breaker within identical `YYYY/MM/DD HH:MM` timestamps |
| `tx_external_id` | Deterministic SHA-256 prefix over `(dataset_version_id, source_row_index, tx_timestamp, canonical_from_account, canonical_to_account, amount_paid, payment_currency)` | Idempotent replay & deduplication key preventing duplicate DB inserts |
| `is_self_loop` | `canonical_from_account == canonical_to_account` | Flags self-transfers (`Reinvestment`) excluded from inter-account topology |
| `is_cross_bank` | `from_bank_code != to_bank_code` | Cross-institution transfer indicator |
| `is_cross_currency` | `payment_currency != receiving_currency` | FX conversion indicator |
| `amount_paid_usd` | `amount_paid * fx_rate_to_usd[payment_currency]` | Currency-normalized USD equivalent (`NUMERIC(18, 4)`) fitted from training FX ratios |
| `amount_received_usd` | `amount_received * fx_rate_to_usd[receiving_currency]` | Currency-normalized received USD equivalent |
| `fx_conversion_gap_ratio` | `(amount_received_usd - amount_paid_usd) / max(amount_paid_usd, 1e-6)` | Detects abnormal value gain/loss during conversion |

---

## 3. Prediction & Score Semantics Dictionary (`FR-A11`)

| Field | Type | Range / Meaning | Explicit Interpretation Rule |
|---|---|---|---|
| `raw_anomaly_score` | `DOUBLE PRECISION` | Unbounded real (`OneClassSVM.decision_function`; inverted `anomaly_index = -decision_function` stored alongside sign) | Distance from learned normal boundary. **Not a probability.** |
| `composite_risk_score` | `NUMERIC(5, 2)` | `0.00` to `100.00` | Monotonic operational triage score mapping model margin + contextual severity into `Low` (`<40`), `Medium` (`40–69.99`), `High` (`70–84.99`), `Critical` (`>=85`). **Not a probability.** |
| `calibrated_probability` | `NUMERIC(6, 5)` nullable | `0.00000` to `1.00000` or `NULL` | Populated **only** when a validation-fitted post-hoc calibrator exists; displayed with *"Validation-Calibrated Probability"* label and `N/A` otherwise. |
| `is_uncertain_boundary` | `BOOLEAN` | `abs(decision_function) < epsilon` | Flags borderline transactions for mandatory human verification (`FR-D09`). |
