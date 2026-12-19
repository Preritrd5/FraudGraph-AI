# FraudGraph AI — Database Implementation Report

**Document ID:** `FG-P4-DOC-02`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  
**Engine:** PostgreSQL `17.12` on Supabase (`wraplivqioyxmxguwxxu`)  

---

## 1. Implemented Schema Summary (19 Public Tables)

All **19** normalized relational tables from Phase 2 architecture (18 core/child entities + `background_jobs` for Phase 4 Section 20 persistent async job tracking) were created cleanly in `public` with `RLS = true` on every table:

| # | Table | Primary Key | Key Constraints & Financial / Lineage Standards |
|---|---|---|---|
| 1 | `user_profiles` | `id UUID FK -> auth.users` | Unique `email`, `display_name` length check, `updated_at` trigger |
| 2 | `user_preferences` | `user_id UUID FK -> user_profiles` | `theme IN ('obsidian','arctic')`, `default_graph_mode IN ('2d','3d')`, `graph_node_cap BETWEEN 50 AND 1500` |
| 3 | `datasets` | `id UUID` | 64-char `sha256_hash`, `file_size_bytes > 0`, `validation_status`, `processing_status`, partial unique active index |
| 4 | `accounts` | `id UUID` | `UNIQUE (dataset_id, canonical_account_id)`, `NUMERIC(18,4)` totals, `account_risk_score BETWEEN 0 AND 100`, `risk_tier` |
| 5 | `transactions` | `id UUID` | `UNIQUE (dataset_id, tx_external_id)`, `NUMERIC(18,4) > 0` amounts, `TIMESTAMPTZ` UTC, `is_self_loop`, `ingestion_source` |
| 6 | `ml_experiments` | `id UUID` | `algorithm IN ('one_class_svm','isolation_forest','lof')`, `feature_tier`, `progress_pct 0..100` |
| 7 | `ml_models` | `id UUID` | `version_tag UNIQUE`, 64-char `sha256_digest`, partial unique active model index |
| 8 | `ml_evaluations` | `id UUID` | `UNIQUE (model_id, split_name)`, `NUMERIC(6,5)` precision/recall/F1/AP/FPR, PR curve & confusion matrix JSONB |
| 9 | `predictions` | `id UUID` | `UNIQUE (transaction_id, model_id)`, separate `raw_anomaly_score`, `composite_risk_score`, nullable `calibrated_probability` |
| 10 | `alerts` | `id UUID` | `severity`, `status`, `is_uncertain_boundary`, indexed queue `(status, severity, created_at DESC)` |
| 11 | `human_reviews` | `id UUID` | `verdict IN ('confirmed_suspicious','false_positive','uncertain')` |
| 12 | `replay_sessions` | `id UUID` | `speed_multiplier IN (1.0,2.0,5.0,10.0,25.0)`, `start/current/end_row_index`, status checkpointing |
| 13 | `graph_snapshots` | `id UUID` | Temporal snapshot metadata + `top_clusters JSONB` |
| 14 | `investigation_cases` | `id UUID` | `case_number UNIQUE`, `priority`, `status` workflow states |
| 15 | `case_evidence` | `id UUID` | `evidence_type` check + FK to `investigation_cases` (`ON DELETE CASCADE`) |
| 16 | `case_notes` | `id UUID` | Non-empty `content_markdown` + `updated_at` trigger |
| 17 | `investigation_reports` | `id UUID` | `format IN ('markdown','json','html_print')` + `storage_path` |
| 18 | `background_jobs` | `id UUID` | `job_type`, `status`, `progress_pct`, `retry_count`, timestamps |
| 19 | `audit_logs` | `id BIGINT GENERATED ALWAYS` | Append-only audit stream indexed by `(entity_type, entity_id, created_at DESC)` |

**Total Public Indexes Verified:** `50` (covering primary keys, unique constraints, chronological transaction scans, sender/receiver lookups, non-self-loop partial index, risk sorting, alert queues, case ownership, and audit timelines).
