# FraudGraph AI — PostgreSQL Database Schema Design & ER Diagram

**Document ID:** `FG-P2-DOC-11`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Status:** Design Proposal Only *(No migrations executed during Phase 2)*  

> [!IMPORTANT]
> **Timezone & Monetary Precision Standards:**
> - **Timestamps:** All temporal columns use `TIMESTAMPTZ` stored strictly in **UTC**. Dataset strings (`YYYY/MM/DD HH:MM` without explicit offset) are parsed as UTC for deterministic chronological ordering.
> - **Financial Amounts:** All monetary values use exact fixed-point `NUMERIC(18, 4)` (never floating-point `REAL`/`DOUBLE PRECISION`) to eliminate rounding drift.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    user_profiles ||--|| user_preferences : "has"
    user_profiles ||--o{ datasets : "uploads"
    user_profiles ||--o{ investigation_cases : "owns/assigned"
    user_profiles ||--o{ case_notes : "authors"
    user_profiles ||--o{ human_reviews : "submits"
    user_profiles ||--o{ audit_logs : "triggers"

    datasets ||--o{ accounts : "contains"
    datasets ||--o{ transactions : "contains"
    datasets ||--o{ ml_experiments : "evaluated_on"
    datasets ||--o{ replay_sessions : "replays"
    datasets ||--o{ graph_snapshots : "summarizes"

    accounts ||--o{ transactions : "sends (from_account)"
    accounts ||--o{ transactions : "receives (to_account)"
    accounts ||--o{ alerts : "subject_of"

    ml_experiments ||--o{ ml_models : "produces"
    ml_models ||--o{ predictions : "scores"

    transactions ||--o{ predictions : "scored_by"
    transactions ||--o{ alerts : "triggers"
    transactions ||--o{ human_reviews : "reviewed_in"

    alerts ||--o{ investigation_cases : "escalates_to"
    investigation_cases ||--o{ case_evidence : "attaches"
    investigation_cases ||--o{ case_notes : "documents"
    investigation_cases ||--o{ investigation_reports : "exports"
```

---

## 2. Consolidated Table Specifications (16 Core Tables)

Candidate entities from Section 11 (e.g., institutions + accounts, account profiles + risk assessments, case history + system audit logs) are cleanly consolidated where appropriate to prevent over-fragmented joins while preserving strict normalization.

### 2.1 `user_profiles`
- **Purpose:** Synchronized investigator profile linked 1:1 to `auth.users`.
- **Columns:** `id UUID PK FK -> auth.users(id) ON DELETE CASCADE`, `email TEXT NOT NULL UNIQUE`, `display_name TEXT NOT NULL`, `role TEXT NOT NULL DEFAULT 'investigator' CHECK (role IN ('investigator', 'analyst'))`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **RLS:** `SELECT` / `UPDATE` where `auth.uid() = id`; `SELECT` display metadata allowed for authenticated workspace collaborators.
- **Storage Est.:** `< 1 MB`.

### 2.2 `user_preferences`
- **Purpose:** Persistent UI/accessibility settings (`FR-H10`, `PG-09`).
- **Columns:** `user_id UUID PK FK -> user_profiles(id) ON DELETE CASCADE`, `theme TEXT NOT NULL DEFAULT 'obsidian' CHECK (theme IN ('obsidian', 'arctic'))`, `reduced_motion BOOLEAN NOT NULL DEFAULT false`, `default_graph_mode TEXT NOT NULL DEFAULT '3d' CHECK (default_graph_mode IN ('2d', '3d'))`, `graph_node_cap INTEGER NOT NULL DEFAULT 300 CHECK (graph_node_cap BETWEEN 50 AND 1500)`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **RLS:** Strict `ALL` where `auth.uid() = user_id`.
- **Storage Est.:** `< 1 MB`.

### 2.3 `datasets`
- **Purpose:** Dataset version manifests, quality metrics, and split boundaries (`FR-G01`, `FR-G03`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `uploaded_by UUID FK -> user_profiles(id)`, `name TEXT NOT NULL`, `source_type TEXT NOT NULL CHECK (source_type IN ('ibm_aml_hi_small', 'ibm_aml_li_small', 'custom_csv', 'custom_parquet'))`, `storage_path TEXT`, `parquet_manifest_path TEXT`, `sha256_hash TEXT NOT NULL`, `total_rows BIGINT NOT NULL CHECK (total_rows > 0)`, `operational_rows BIGINT NOT NULL DEFAULT 0`, `illicit_count BIGINT NOT NULL DEFAULT 0`, `min_timestamp TIMESTAMPTZ NOT NULL`, `max_timestamp TIMESTAMPTZ NOT NULL`, `train_cutoff_ts TIMESTAMPTZ`, `val_cutoff_ts TIMESTAMPTZ`, `quality_summary JSONB NOT NULL DEFAULT '{}'`, `is_active BOOLEAN NOT NULL DEFAULT false`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **Constraints/Indexes:** Partial unique index `idx_datasets_single_active ON datasets(is_active) WHERE is_active = true`.
- **RLS:** `SELECT` for `authenticated`; `INSERT`/`UPDATE` via authenticated owner or `service_role`.
- **Storage Est.:** `< 1 MB`.

### 2.4 `accounts`
- **Purpose:** Canonical `(bank_code, account_raw)` entities with consolidated behavioural baseline, graph metrics, and current account risk assessment (`FR-A05`, `FR-A07`, `FR-B09`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `dataset_id UUID NOT NULL FK -> datasets(id) ON DELETE CASCADE`, `canonical_account_id TEXT NOT NULL`, `bank_code TEXT NOT NULL`, `account_raw TEXT NOT NULL`, `entity_name TEXT`, `total_in_tx BIGINT NOT NULL DEFAULT 0`, `total_out_tx BIGINT NOT NULL DEFAULT 0`, `total_in_usd NUMERIC(18,4) NOT NULL DEFAULT 0`, `total_out_usd NUMERIC(18,4) NOT NULL DEFAULT 0`, `self_loop_count BIGINT NOT NULL DEFAULT 0`, `unique_counterparties INTEGER NOT NULL DEFAULT 0`, `behaviour_baseline JSONB NOT NULL DEFAULT '{}'`, `graph_metrics JSONB NOT NULL DEFAULT '{}'`, `cluster_id TEXT`, `account_risk_score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (account_risk_score BETWEEN 0 AND 100)`, `risk_tier TEXT NOT NULL DEFAULT 'Low' CHECK (risk_tier IN ('Low','Medium','High','Critical'))`, `ato_shift_score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (ato_shift_score BETWEEN 0 AND 100)`, `last_tx_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **Constraints/Indexes:** `UNIQUE (dataset_id, canonical_account_id)`; `CREATE INDEX idx_accounts_risk ON accounts(dataset_id, account_risk_score DESC)`; `CREATE INDEX idx_accounts_cluster ON accounts(dataset_id, cluster_id)`; `CREATE INDEX idx_accounts_search ON accounts(dataset_id, canonical_account_id text_pattern_ops)`.
- **RLS:** `SELECT` for `authenticated`; mutations restricted to `service_role` (FastAPI).
- **Storage Est.:** ~100K operational accounts $\times$ ~450 bytes $\approx$ **45 MB** (with indexes).

### 2.5 `transactions`
- **Purpose:** Operational chronological ledger slice supporting Monitor, Replay, Account Ledger, and Graph drill-down (`FR-A01`, `FR-E03`, `FR-H11`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `dataset_id UUID NOT NULL FK -> datasets(id) ON DELETE CASCADE`, `tx_external_id TEXT NOT NULL`, `source_row_index BIGINT NOT NULL`, `tx_timestamp TIMESTAMPTZ NOT NULL`, `from_account_id UUID NOT NULL FK -> accounts(id)`, `to_account_id UUID NOT NULL FK -> accounts(id)`, `from_bank_code TEXT NOT NULL`, `to_bank_code TEXT NOT NULL`, `amount_received NUMERIC(18,4) NOT NULL CHECK (amount_received > 0)`, `receiving_currency TEXT NOT NULL`, `amount_paid NUMERIC(18,4) NOT NULL CHECK (amount_paid > 0)`, `payment_currency TEXT NOT NULL`, `amount_paid_usd NUMERIC(18,4) NOT NULL CHECK (amount_paid_usd > 0)`, `amount_received_usd NUMERIC(18,4) NOT NULL CHECK (amount_received_usd > 0)`, `payment_format TEXT NOT NULL`, `is_self_loop BOOLEAN NOT NULL DEFAULT false`, `is_cross_bank BOOLEAN NOT NULL DEFAULT false`, `is_cross_currency BOOLEAN NOT NULL DEFAULT false`, `is_laundering_label BOOLEAN`, `ingestion_source TEXT NOT NULL DEFAULT 'dataset_slice' CHECK (ingestion_source IN ('dataset_slice', 'replay', 'simulated'))`.
- **Constraints/Indexes:** `UNIQUE (dataset_id, tx_external_id)`; `CREATE INDEX idx_tx_chrono ON transactions(dataset_id, tx_timestamp DESC, source_row_index DESC)`; `CREATE INDEX idx_tx_from ON transactions(from_account_id, tx_timestamp DESC)`; `CREATE INDEX idx_tx_to ON transactions(to_account_id, tx_timestamp DESC)`; `CREATE INDEX idx_tx_non_self ON transactions(dataset_id, tx_timestamp) WHERE is_self_loop = false`.
- **Partitioning Assessment:** At the operational slice target (100K–250K rows), a single well-indexed table outperforms partitioned complexity; declarative range partitioning by `tx_timestamp` will only be enabled if upgraded to Pro Tier with $> 2\text{M}$ rows in PostgreSQL.
- **RLS:** `SELECT` for `authenticated`; `INSERT`/`UPDATE` via `service_role`.
- **Storage Est.:** ~150K operational rows $\times$ ~420 bytes (with indexes) $\approx$ **63 MB**.

### 2.6 `ml_experiments`
- **Purpose:** Async training job state, feature tier, hyperparameters, split hashes, and runtime tracking (`FR-G07`, `MLR-09`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `dataset_id UUID NOT NULL FK -> datasets(id) ON DELETE CASCADE`, `created_by UUID FK -> user_profiles(id)`, `name TEXT NOT NULL`, `algorithm TEXT NOT NULL CHECK (algorithm IN ('one_class_svm', 'isolation_forest', 'lof'))`, `feature_tier TEXT NOT NULL CHECK (feature_tier IN ('tier1_tx', 'tier2_behaviour', 'tier3_graph'))`, `random_seed INTEGER NOT NULL`, `normal_sample_limit INTEGER NOT NULL CHECK (normal_sample_limit > 0)`, `hyperparameters JSONB NOT NULL`, `status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled'))`, `progress_pct SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100)`, `train_runtime_sec DOUBLE PRECISION`, `error_message TEXT`, `started_at TIMESTAMPTZ`, `completed_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **RLS:** `SELECT` for `authenticated`; writes via `service_role`.

### 2.7 `ml_models`
- **Purpose:** Versioned `.joblib` model registry & active promotion pointer (`FR-G18`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `experiment_id UUID NOT NULL FK -> ml_experiments(id) ON DELETE CASCADE`, `version_tag TEXT NOT NULL UNIQUE`, `storage_path TEXT NOT NULL`, `sha256_digest TEXT NOT NULL`, `sklearn_version TEXT NOT NULL`, `feature_schema JSONB NOT NULL`, `fx_table JSONB NOT NULL`, `decision_threshold DOUBLE PRECISION NOT NULL`, `boundary_epsilon DOUBLE PRECISION NOT NULL DEFAULT 0.05`, `has_val_calibrator BOOLEAN NOT NULL DEFAULT false`, `is_active BOOLEAN NOT NULL DEFAULT false`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **Indexes:** Partial unique index `idx_ml_models_single_active ON ml_models(is_active) WHERE is_active = true`.
- **RLS:** `SELECT` for `authenticated`; mutations via `service_role`.

### 2.8 `ml_evaluations`
- **Purpose:** Held-out test/validation metrics, confusion matrix, Precision@K, PR curve arrays, latency, FP slices, and SHAP feasibility benchmarks (`FR-G08`..`FR-G17`, `FR-D08`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `model_id UUID NOT NULL FK -> ml_models(id) ON DELETE CASCADE`, `split_name TEXT NOT NULL CHECK (split_name IN ('validation', 'test', 'unseen_typology'))`, `precision_score NUMERIC(6,5) NOT NULL`, `recall_score NUMERIC(6,5) NOT NULL`, `f1_score NUMERIC(6,5) NOT NULL`, `average_precision NUMERIC(6,5) NOT NULL`, `fpr NUMERIC(6,5) NOT NULL`, `precision_at_k JSONB NOT NULL`, `confusion_matrix JSONB NOT NULL`, `pr_curve_points JSONB NOT NULL`, `fp_slice_analysis JSONB NOT NULL DEFAULT '{}'`, `inference_p50_ms DOUBLE PRECISION NOT NULL`, `inference_p95_ms DOUBLE PRECISION NOT NULL`, `shap_benchmark JSONB`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **RLS:** `SELECT` for `authenticated`; mutations via `service_role`.

### 2.9 `predictions`
- **Purpose:** Model inference outputs & cached XAI payloads per scored transaction (`FR-A03`, `FR-A11`, `FR-D01`..`FR-D09`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `transaction_id UUID NOT NULL FK -> transactions(id) ON DELETE CASCADE`, `model_id UUID NOT NULL FK -> ml_models(id) ON DELETE CASCADE`, `raw_anomaly_score DOUBLE PRECISION NOT NULL`, `composite_risk_score NUMERIC(5,2) NOT NULL CHECK (composite_risk_score BETWEEN 0 AND 100)`, `calibrated_probability NUMERIC(6,5) CHECK (calibrated_probability IS NULL OR (calibrated_probability BETWEEN 0 AND 1))`, `is_flagged BOOLEAN NOT NULL`, `is_uncertain_boundary BOOLEAN NOT NULL DEFAULT false`, `inference_latency_ms DOUBLE PRECISION NOT NULL`, `statistical_deviations JSONB NOT NULL DEFAULT '{}'`, `perturbation_sensitivity JSONB NOT NULL DEFAULT '{}'`, `shap_explanation JSONB`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **Constraints/Indexes:** `UNIQUE (transaction_id, model_id)`; `CREATE INDEX idx_pred_flagged ON predictions(model_id, is_flagged, composite_risk_score DESC)`.
- **RLS:** `SELECT` for `authenticated`; mutations via `service_role`.
- **Storage Est.:** ~150K scored rows $\approx$ **55 MB** (heavy `shap_explanation` populated lazily on demand only for inspected flagged rows).

### 2.10 `alerts`
- **Purpose:** Persistent suspicious activity triage queue (`FR-A08`, `PG-05`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `dataset_id UUID NOT NULL FK -> datasets(id) ON DELETE CASCADE`, `transaction_id UUID FK -> transactions(id) ON DELETE SET NULL`, `account_id UUID NOT NULL FK -> accounts(id) ON DELETE CASCADE`, `prediction_id UUID FK -> predictions(id) ON DELETE SET NULL`, `severity TEXT NOT NULL CHECK (severity IN ('Low','Medium','High','Critical'))`, `status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','acknowledged','under_review','escalated','dismissed'))`, `trigger_reason TEXT NOT NULL`, `raw_anomaly_score DOUBLE PRECISION NOT NULL`, `composite_risk_score NUMERIC(5,2) NOT NULL`, `is_uncertain_boundary BOOLEAN NOT NULL DEFAULT false`, `assigned_to UUID FK -> user_profiles(id)`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **Indexes:** `CREATE INDEX idx_alerts_queue ON alerts(status, severity, created_at DESC)`.
- **RLS:** `SELECT` / `UPDATE` (triage status) for `authenticated`; `INSERT` via `service_role`.

### 2.11 `human_reviews`
- **Purpose:** Analyst verification verdicts feeding false-positive analysis (`FR-D09`, `FR-E11`, `FR-G14`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `transaction_id UUID NOT NULL FK -> transactions(id) ON DELETE CASCADE`, `alert_id UUID FK -> alerts(id) ON DELETE SET NULL`, `reviewer_id UUID NOT NULL FK -> user_profiles(id)`, `verdict TEXT NOT NULL CHECK (verdict IN ('confirmed_suspicious', 'false_positive', 'uncertain'))`, `rationale TEXT`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **RLS:** `SELECT` for `authenticated`; `INSERT` where `auth.uid() = reviewer_id`.

### 2.12 `replay_sessions`
- **Purpose:** Persistent historical replay cursor & state (`Section 13`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `dataset_id UUID NOT NULL FK -> datasets(id) ON DELETE CASCADE`, `model_id UUID NOT NULL FK -> ml_models(id)`, `initiated_by UUID NOT NULL FK -> user_profiles(id)`, `status TEXT NOT NULL CHECK (status IN ('idle','running','paused','stopped','completed'))`, `speed_multiplier NUMERIC(4,1) NOT NULL DEFAULT 1.0 CHECK (speed_multiplier IN (1.0, 2.0, 5.0, 10.0, 25.0))`, `start_row_index BIGINT NOT NULL`, `current_row_index BIGINT NOT NULL`, `end_row_index BIGINT NOT NULL`, `processed_count BIGINT NOT NULL DEFAULT 0`, `alerts_generated BIGINT NOT NULL DEFAULT 0`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **RLS:** `SELECT` for `authenticated`; control updates via FastAPI (`service_role`) after JWT validation.

### 2.13 `graph_snapshots`
- **Purpose:** Materialized cluster summaries and temporal snapshot metadata (`FR-B07`, `FR-B10`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `dataset_id UUID NOT NULL FK -> datasets(id) ON DELETE CASCADE`, `snapshot_ts TIMESTAMPTZ NOT NULL`, `window_hours INTEGER NOT NULL`, `node_count INTEGER NOT NULL`, `edge_count INTEGER NOT NULL`, `community_count INTEGER NOT NULL`, `top_clusters JSONB NOT NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **RLS:** `SELECT` for `authenticated`; writes via `service_role`.

### 2.14 `investigation_cases`
- **Purpose:** Persistent fraud/AML investigation cases (`FR-E06`, `FR-E07`, `PG-06`).
- **Columns:** `id UUID PK DEFAULT gen_random_uuid()`, `case_number TEXT NOT NULL UNIQUE`, `title TEXT NOT NULL`, `description TEXT`, `priority TEXT NOT NULL CHECK (priority IN ('Low','Medium','High','Critical'))`, `status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_review','escalated','closed_confirmed','closed_false_positive'))`, `owner_id UUID NOT NULL FK -> user_profiles(id)`, `primary_account_id UUID FK -> accounts(id)`, `source_alert_id UUID FK -> alerts(id)`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **RLS:** Owner/collaborator isolation (`auth.uid() = owner_id` for personal isolation, or explicitly scoped team policy finalized in Phase 4).

### 2.15 `case_evidence` & `case_notes` & `investigation_reports` (3 Investigation Sub-Tables)
- **`case_evidence`:** `id UUID PK`, `case_id UUID FK -> investigation_cases(id) ON DELETE CASCADE`, `added_by UUID FK -> user_profiles(id)`, `evidence_type TEXT CHECK (evidence_type IN ('transaction','account','alert','graph_snapshot','file'))`, `reference_id TEXT`, `snapshot_payload JSONB`, `storage_path TEXT`, `caption TEXT`, `created_at TIMESTAMPTZ DEFAULT now()`.
- **`case_notes`:** `id UUID PK`, `case_id UUID FK -> investigation_cases(id) ON DELETE CASCADE`, `author_id UUID FK -> user_profiles(id)`, `content_markdown TEXT NOT NULL`, `created_at TIMESTAMPTZ DEFAULT now()`, `updated_at TIMESTAMPTZ DEFAULT now()`.
- **`investigation_reports`:** `id UUID PK`, `case_id UUID FK -> investigation_cases(id) ON DELETE CASCADE`, `generated_by UUID FK -> user_profiles(id)`, `format TEXT CHECK (format IN ('markdown','json','html_print'))`, `storage_path TEXT NOT NULL`, `summary_metrics JSONB NOT NULL`, `created_at TIMESTAMPTZ DEFAULT now()`.
- **RLS:** Linked via `EXISTS (SELECT 1 FROM investigation_cases c WHERE c.id = case_id AND c.owner_id = auth.uid())`.

### 2.16 `audit_logs`
- **Purpose:** Immutable audit trail for case timelines, status changes, evidence attachments, human verdicts, and model promotions (`FR-E10`, `SEC-15`).
- **Columns:** `id BIGINT GENERATED ALWAYS AS IDENTITY PK`, `actor_id UUID FK -> user_profiles(id)`, `entity_type TEXT NOT NULL`, `entity_id TEXT NOT NULL`, `action TEXT NOT NULL`, `metadata JSONB NOT NULL DEFAULT '{}'`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **RLS:** Append-only (`INSERT` via `service_role` or authenticated trigger; `UPDATE`/`DELETE` denied for all non-superusers).

**Total Estimated Operational Database Footprint (150K tx slice):** `~45 MB (accounts) + ~63 MB (transactions) + ~55 MB (predictions) + ~15 MB (alerts/cases/ML/audit)` $\approx$ **`~178 MB`** — safely below Supabase Free Tier's **500 MB** ceiling!
