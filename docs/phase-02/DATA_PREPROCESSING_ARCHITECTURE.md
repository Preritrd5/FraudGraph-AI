# FraudGraph AI — Data Preprocessing Architecture

**Document ID:** `FG-P2-DOC-04`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  

---

## 1. End-to-End Preprocessing & Lineage Pipeline

```mermaid
flowchart LR
    A["Raw CSV / Parquet Upload<br/>(HI-Small or Custom Schema)"] --> B["1. Streaming Schema Validator<br/>(Positional Header & Type Check)"]
    B --> C["2. Canonicalization & Cleaning<br/>(Bank:Account Keys, Amount > 0, UTC Timestamp)"]
    C --> D["3. Deterministic Chronological Sort<br/>ORDER BY (tx_timestamp, source_row_index)"]
    D --> E["4. Versioned Parquet Lake<br/>(Dataset Hash + Manifest Metadata)"]
    E --> F["5. Chronological Split<br/>Train (60%) < Val (20%) < Test (20%)"]
    F --> G["6. Train-Only Estimators<br/>(FX Table, Encoders, Robust/StandardScaler)"]
    G --> H["7. Causal Feature Transform<br/>(Tier 1 Tx, Tier 2 Behaviour, Tier 3 Graph)"]
    H --> I["8. Operational Slice Export<br/>(Bounded PostgreSQL Ingestion)"]
```

---

## 2. Pipeline Stage Specifications

### Stage 1: Ingestion & Positional Schema Validation
- Validate file extension (`.csv`, `.parquet`), MIME type, size limit, and non-empty row count.
- **Duplicate Header Guard:** Read raw CSV using positional column validation (`len(columns) == 11` for IBM AML schema) and explicitly map index `2 -> from_account_raw` and index `4 -> to_account_raw` (matching Pandas `Account` and `Account.1`) so duplicate CSV header names never cause silent column overwrite.
- Support custom dataset uploads in ML Lab (`FR-G01`) via a declarative column-mapping validator enforcing presence of: `timestamp`, `from_bank`, `from_account`, `to_bank`, `to_account`, `amount_paid`, `payment_currency`, `amount_received`, `receiving_currency`, `payment_format`, and optional `is_laundering`.

### Stage 2: Missing Value, Duplicate & Type Normalization
- **Missing Values:** Reject or quarantine rows missing critical keys (`timestamp`, account IDs, positive numeric amounts). For optional custom schemas with missing categoricals, impute `'UNKNOWN'`; for numeric gaps, apply **train-fitted median imputation** plus missingness indicator flags.
- **Invalid Amounts:** Filter/flag rows with non-finite or `<= 0` amounts (`0` found in IBM AML sample, enforced defensively).
- **Duplicate Handling:** Retain legitimate repeated identical-minute transfers only with distinct `source_row_index`; drop exact bit-for-bit duplicate ingestion batches via deterministic `tx_external_id` idempotency keys.
- **Type Normalization:** Zero-pad/stringify `from_bank_code` and `to_bank_code` consistently; normalize currency strings (`str.strip()`); parse `Timestamp` strictly as UTC `TIMESTAMPTZ` (preserving minute precision + stable row order).

### Stage 3: Canonical Account Identifier
- Define `canonical_account_id = f"{bank_code}:{account_raw}"` (e.g., `010:8000EBD30`).
- Prevents collisions if two different banks share an identical raw account number across the full 515K+ account universe.

### Stage 4: Deterministic Chronological Ordering & Versioning
- Because 48.28% of inspected sample rows were non-monotonic in raw CSV order, sort the entire ingested dataset deterministically by `(tx_timestamp ASC, source_row_index ASC)` **before** assigning sequential event IDs, partitioning, or computing rolling/graph features.
- Compute SHA-256 checksum over raw file + preprocessing config version and persist a dataset manifest (`dataset_versions` table) recording row count, date span, illicit rate, and Parquet path.

### Stage 5: Chronological Partitioning & Leakage Prevention
- Partition strictly by timestamp cutoffs ($T_{\text{train\_end}} < T_{\text{val\_end}} < T_{\text{test\_end}}$), tentatively **60% / 20% / 20%** of chronological time/volume (finalized against full-dataset illicit distribution in Phase 5 so validation and test each contain substantial positive illicit samples across multi-day chains):
  - **Train Partition (`[T_0, T_train_end]`):** All transactions available for computing historical baselines; **`OneClassSVM` trains exclusively on rows with `is_laundering == 0`**.
  - **Validation Partition (`(T_train_end, T_val_end]`):** Contains both normal and illicit rows; used exclusively for FX/feature sanity checks, `nu`/`gamma`/kernel selection, threshold $\tau^*$ calibration, and optional post-hoc score calibration.
  - **Test Partition (`(T_val_end, T_test_end]`):** Strictly frozen until final evaluation; zero hyperparameter tuning, scaling, or encoding fits may touch test rows.
- **Gap/Purge Consideration:** Multi-day laundering chains (`HI-Small_Patterns.txt`) crossing split boundaries will be audited in Phase 5 so split-boundary leakage (e.g., partial pattern split across val/test) is explicitly logged and evaluated.

### Stage 6: Currency-Aware Normalization & Train-Only Transformations
- **Train-Only FX Rate Estimation:** Using cross-currency rows (`payment_currency != receiving_currency`) inside the **Train** partition only, compute median `amount_paid / amount_received` ratios anchored to `US Dollar = 1.0` (verified in Phase 2 sample as deterministic simulation FX rates, e.g., `Euro ~ 1.1717 USD`, `AUD ~ 0.7077 USD`), with static documented fallback rates only for currencies lacking cross-currency pairs in Train.
- Compute `amount_paid_usd`, `amount_received_usd`, `log1p(amount_paid_usd)`, and `fx_conversion_gap_ratio`.
- **Categorical Encoding:**
  - Low-cardinality `payment_format` (7 categories) & top currencies: One-Hot Encoding (`OneHotEncoder(handle_unknown='ignore')`) fitted on Train only.
  - High-cardinality banks (`2,499+` in 50K sample) & accounts: Never one-hot encoded; represented via numerical/frequency/graph/behavioural statistics fitted causally.
- **Numerical Scaling:** Fit `RobustScaler` (preferred due to extreme $10^{11}$ dynamic range / outliers) or `StandardScaler` **strictly on Train normal samples**, bundled inside the Scikit-learn `Pipeline` serialized with `Joblib`.

### Stage 7: Feature Validation & Operational DB Slice
- Before training/scoring, automated validation asserts: zero `NaN`/`Inf`, expected column count/order, zero test-index overlap, and timestamp monotonicity.
- For Supabase Free-Tier operational UI (500 MB DB cap), export a curated contiguous chronological operational slice (e.g., latest 100k–200k transactions spanning full multi-day cycles + top cluster accounts, preserving full historical account state summaries computed prior to the slice) into PostgreSQL while keeping the full 5.08M-row Parquet lineage on backend storage for offline ML Lab benchmarking.
