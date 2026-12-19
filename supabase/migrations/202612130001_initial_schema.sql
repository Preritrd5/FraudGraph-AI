-- =============================================================================
-- FraudGraph AI — Migration 0001: Core Relational Schema (19 Tables)
-- Target PostgreSQL: 17.x (Supabase)
-- Standards: UTC TIMESTAMPTZ, NUMERIC(18,4) monetary precision, zero float money
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger function (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. User Profiles (1:1 with auth.users)
CREATE TABLE public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Persistent User Preferences
CREATE TABLE public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'obsidian' CHECK (theme IN ('obsidian', 'arctic')),
  reduced_motion BOOLEAN NOT NULL DEFAULT false,
  default_graph_mode TEXT NOT NULL DEFAULT '3d' CHECK (default_graph_mode IN ('2d', '3d')),
  graph_node_cap INTEGER NOT NULL DEFAULT 300 CHECK (graph_node_cap BETWEEN 50 AND 1500),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Datasets & Processing Manifests
CREATE TABLE public.datasets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uploaded_by UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 180),
  source_type TEXT NOT NULL CHECK (source_type IN ('ibm_aml_hi_small', 'ibm_aml_li_small', 'custom_csv', 'custom_parquet')),
  is_shared BOOLEAN NOT NULL DEFAULT false,
  storage_path TEXT,
  parquet_manifest_path TEXT,
  sha256_hash TEXT NOT NULL CHECK (char_length(sha256_hash) = 64),
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  total_rows BIGINT NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  operational_rows BIGINT NOT NULL DEFAULT 0 CHECK (operational_rows >= 0),
  illicit_count BIGINT NOT NULL DEFAULT 0 CHECK (illicit_count >= 0),
  validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (validation_status IN ('pending', 'validated', 'rejected')),
  processing_status TEXT NOT NULL DEFAULT 'registered' CHECK (processing_status IN ('registered', 'queued', 'processing', 'processed', 'failed')),
  min_timestamp TIMESTAMPTZ,
  max_timestamp TIMESTAMPTZ,
  train_cutoff_ts TIMESTAMPTZ,
  val_cutoff_ts TIMESTAMPTZ,
  quality_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_datasets_single_active ON public.datasets(is_active) WHERE is_active = true;
CREATE INDEX idx_datasets_owner ON public.datasets(uploaded_by, created_at DESC);

CREATE TRIGGER trg_datasets_updated_at
  BEFORE UPDATE ON public.datasets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Canonical Financial Accounts (bank_code:account_raw collision-free)
CREATE TABLE public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id UUID NOT NULL REFERENCES public.datasets(id) ON DELETE CASCADE,
  canonical_account_id TEXT NOT NULL,
  bank_code TEXT NOT NULL,
  account_raw TEXT NOT NULL,
  entity_name TEXT,
  total_in_tx BIGINT NOT NULL DEFAULT 0 CHECK (total_in_tx >= 0),
  total_out_tx BIGINT NOT NULL DEFAULT 0 CHECK (total_out_tx >= 0),
  total_in_usd NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (total_in_usd >= 0),
  total_out_usd NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (total_out_usd >= 0),
  self_loop_count BIGINT NOT NULL DEFAULT 0 CHECK (self_loop_count >= 0),
  unique_counterparties INTEGER NOT NULL DEFAULT 0 CHECK (unique_counterparties >= 0),
  behaviour_baseline JSONB NOT NULL DEFAULT '{}'::jsonb,
  graph_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  cluster_id TEXT,
  account_risk_score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (account_risk_score BETWEEN 0 AND 100),
  risk_tier TEXT NOT NULL DEFAULT 'Low' CHECK (risk_tier IN ('Low', 'Medium', 'High', 'Critical')),
  ato_shift_score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (ato_shift_score BETWEEN 0 AND 100),
  last_tx_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_accounts_dataset_canonical UNIQUE (dataset_id, canonical_account_id)
);

CREATE INDEX idx_accounts_risk ON public.accounts(dataset_id, account_risk_score DESC);
CREATE INDEX idx_accounts_cluster ON public.accounts(dataset_id, cluster_id) WHERE cluster_id IS NOT NULL;
CREATE INDEX idx_accounts_search ON public.accounts(dataset_id, canonical_account_id text_pattern_ops);

CREATE TRIGGER trg_accounts_updated_at
  BEFORE UPDATE ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Financial Transactions (Operational Chronological Slice)
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id UUID NOT NULL REFERENCES public.datasets(id) ON DELETE CASCADE,
  tx_external_id TEXT NOT NULL,
  source_row_index BIGINT NOT NULL CHECK (source_row_index >= 0),
  tx_timestamp TIMESTAMPTZ NOT NULL,
  from_account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  to_account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  from_bank_code TEXT NOT NULL,
  to_bank_code TEXT NOT NULL,
  amount_received NUMERIC(18,4) NOT NULL CHECK (amount_received > 0),
  receiving_currency TEXT NOT NULL,
  amount_paid NUMERIC(18,4) NOT NULL CHECK (amount_paid > 0),
  payment_currency TEXT NOT NULL,
  amount_paid_usd NUMERIC(18,4) NOT NULL CHECK (amount_paid_usd > 0),
  amount_received_usd NUMERIC(18,4) NOT NULL CHECK (amount_received_usd > 0),
  payment_format TEXT NOT NULL,
  is_self_loop BOOLEAN NOT NULL DEFAULT false,
  is_cross_bank BOOLEAN NOT NULL DEFAULT false,
  is_cross_currency BOOLEAN NOT NULL DEFAULT false,
  is_laundering_label BOOLEAN,
  ingestion_source TEXT NOT NULL DEFAULT 'dataset_slice' CHECK (ingestion_source IN ('dataset_slice', 'replay', 'simulated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_transactions_dataset_external UNIQUE (dataset_id, tx_external_id)
);

CREATE INDEX idx_tx_chrono ON public.transactions(dataset_id, tx_timestamp DESC, source_row_index DESC);
CREATE INDEX idx_tx_from ON public.transactions(from_account_id, tx_timestamp DESC);
CREATE INDEX idx_tx_to ON public.transactions(to_account_id, tx_timestamp DESC);
CREATE INDEX idx_tx_non_self ON public.transactions(dataset_id, tx_timestamp) WHERE is_self_loop = false;

-- 6. ML Experiments (Training Runs)
CREATE TABLE public.ml_experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id UUID NOT NULL REFERENCES public.datasets(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  algorithm TEXT NOT NULL CHECK (algorithm IN ('one_class_svm', 'isolation_forest', 'lof')),
  feature_tier TEXT NOT NULL CHECK (feature_tier IN ('tier1_tx', 'tier2_behaviour', 'tier3_graph')),
  random_seed INTEGER NOT NULL,
  normal_sample_limit INTEGER NOT NULL CHECK (normal_sample_limit > 0),
  hyperparameters JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
  progress_pct SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  train_runtime_sec DOUBLE PRECISION,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ml_experiments_dataset ON public.ml_experiments(dataset_id, created_at DESC);

CREATE TRIGGER trg_ml_experiments_updated_at
  BEFORE UPDATE ON public.ml_experiments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. ML Model Versions & Artifact Registry
CREATE TABLE public.ml_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES public.ml_experiments(id) ON DELETE CASCADE,
  version_tag TEXT NOT NULL UNIQUE,
  storage_path TEXT NOT NULL,
  sha256_digest TEXT NOT NULL CHECK (char_length(sha256_digest) = 64),
  sklearn_version TEXT NOT NULL,
  feature_schema JSONB NOT NULL,
  fx_table JSONB NOT NULL,
  decision_threshold DOUBLE PRECISION NOT NULL,
  boundary_epsilon DOUBLE PRECISION NOT NULL DEFAULT 0.05 CHECK (boundary_epsilon > 0),
  has_val_calibrator BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_ml_models_single_active ON public.ml_models(is_active) WHERE is_active = true;

-- 8. ML Model Evaluation Results
CREATE TABLE public.ml_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id UUID NOT NULL REFERENCES public.ml_models(id) ON DELETE CASCADE,
  split_name TEXT NOT NULL CHECK (split_name IN ('validation', 'test', 'unseen_typology')),
  precision_score NUMERIC(6,5) NOT NULL CHECK (precision_score BETWEEN 0 AND 1),
  recall_score NUMERIC(6,5) NOT NULL CHECK (recall_score BETWEEN 0 AND 1),
  f1_score NUMERIC(6,5) NOT NULL CHECK (f1_score BETWEEN 0 AND 1),
  average_precision NUMERIC(6,5) NOT NULL CHECK (average_precision BETWEEN 0 AND 1),
  fpr NUMERIC(6,5) NOT NULL CHECK (fpr BETWEEN 0 AND 1),
  precision_at_k JSONB NOT NULL,
  confusion_matrix JSONB NOT NULL,
  pr_curve_points JSONB NOT NULL,
  fp_slice_analysis JSONB NOT NULL DEFAULT '{}'::jsonb,
  inference_p50_ms DOUBLE PRECISION NOT NULL CHECK (inference_p50_ms >= 0),
  inference_p95_ms DOUBLE PRECISION NOT NULL CHECK (inference_p95_ms >= 0),
  shap_benchmark JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_ml_eval_model_split UNIQUE (model_id, split_name)
);

-- 9. Transaction Predictions & XAI Cache
CREATE TABLE public.predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  model_id UUID NOT NULL REFERENCES public.ml_models(id) ON DELETE CASCADE,
  raw_anomaly_score DOUBLE PRECISION NOT NULL,
  composite_risk_score NUMERIC(5,2) NOT NULL CHECK (composite_risk_score BETWEEN 0 AND 100),
  calibrated_probability NUMERIC(6,5) CHECK (calibrated_probability IS NULL OR (calibrated_probability BETWEEN 0 AND 1)),
  is_flagged BOOLEAN NOT NULL,
  is_uncertain_boundary BOOLEAN NOT NULL DEFAULT false,
  inference_latency_ms DOUBLE PRECISION NOT NULL CHECK (inference_latency_ms >= 0),
  statistical_deviations JSONB NOT NULL DEFAULT '{}'::jsonb,
  perturbation_sensitivity JSONB NOT NULL DEFAULT '{}'::jsonb,
  shap_explanation JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_predictions_tx_model UNIQUE (transaction_id, model_id)
);

CREATE INDEX idx_pred_flagged ON public.predictions(model_id, is_flagged, composite_risk_score DESC);

-- 10. Suspicious Activity Alerts
CREATE TABLE public.alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id UUID NOT NULL REFERENCES public.datasets(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  prediction_id UUID REFERENCES public.predictions(id) ON DELETE SET NULL,
  severity TEXT NOT NULL CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'acknowledged', 'under_review', 'escalated', 'dismissed')),
  trigger_reason TEXT NOT NULL,
  raw_anomaly_score DOUBLE PRECISION NOT NULL,
  composite_risk_score NUMERIC(5,2) NOT NULL CHECK (composite_risk_score BETWEEN 0 AND 100),
  is_uncertain_boundary BOOLEAN NOT NULL DEFAULT false,
  assigned_to UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_alerts_queue ON public.alerts(status, severity, created_at DESC);
CREATE INDEX idx_alerts_account ON public.alerts(account_id, created_at DESC);

CREATE TRIGGER trg_alerts_updated_at
  BEFORE UPDATE ON public.alerts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Human Review Verdicts
CREATE TABLE public.human_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  alert_id UUID REFERENCES public.alerts(id) ON DELETE SET NULL,
  reviewer_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  verdict TEXT NOT NULL CHECK (verdict IN ('confirmed_suspicious', 'false_positive', 'uncertain')),
  rationale TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_human_reviews_reviewer ON public.human_reviews(reviewer_id, created_at DESC);

-- 12. Historical Replay Sessions & Checkpoints
CREATE TABLE public.replay_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id UUID NOT NULL REFERENCES public.datasets(id) ON DELETE CASCADE,
  model_id UUID REFERENCES public.ml_models(id) ON DELETE SET NULL,
  initiated_by UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'paused', 'stopped', 'completed', 'failed')),
  speed_multiplier NUMERIC(4,1) NOT NULL DEFAULT 1.0 CHECK (speed_multiplier IN (1.0, 2.0, 5.0, 10.0, 25.0)),
  start_row_index BIGINT NOT NULL DEFAULT 0 CHECK (start_row_index >= 0),
  current_row_index BIGINT NOT NULL DEFAULT 0 CHECK (current_row_index >= 0),
  end_row_index BIGINT NOT NULL DEFAULT 0 CHECK (end_row_index >= 0),
  processed_count BIGINT NOT NULL DEFAULT 0 CHECK (processed_count >= 0),
  alerts_generated BIGINT NOT NULL DEFAULT 0 CHECK (alerts_generated >= 0),
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_replay_sessions_owner ON public.replay_sessions(initiated_by, created_at DESC);

CREATE TRIGGER trg_replay_sessions_updated_at
  BEFORE UPDATE ON public.replay_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 13. Graph Snapshots & Community Summaries
CREATE TABLE public.graph_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id UUID NOT NULL REFERENCES public.datasets(id) ON DELETE CASCADE,
  snapshot_ts TIMESTAMPTZ NOT NULL,
  window_hours INTEGER NOT NULL CHECK (window_hours > 0),
  node_count INTEGER NOT NULL CHECK (node_count >= 0),
  edge_count INTEGER NOT NULL CHECK (edge_count >= 0),
  community_count INTEGER NOT NULL CHECK (community_count >= 0),
  top_clusters JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_graph_snapshots_dataset_ts ON public.graph_snapshots(dataset_id, snapshot_ts DESC);

-- 14. Investigation Cases
CREATE TABLE public.investigation_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  description TEXT,
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'escalated', 'closed_confirmed', 'closed_false_positive')),
  owner_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  primary_account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  source_alert_id UUID REFERENCES public.alerts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_cases_owner_status ON public.investigation_cases(owner_id, status, updated_at DESC);

CREATE TRIGGER trg_investigation_cases_updated_at
  BEFORE UPDATE ON public.investigation_cases
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 15. Case Evidence
CREATE TABLE public.case_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.investigation_cases(id) ON DELETE CASCADE,
  added_by UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('transaction', 'account', 'alert', 'graph_snapshot', 'file')),
  reference_id TEXT,
  snapshot_payload JSONB,
  storage_path TEXT,
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_case_evidence_case ON public.case_evidence(case_id, created_at DESC);

-- 16. Investigator Case Notes
CREATE TABLE public.case_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.investigation_cases(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  content_markdown TEXT NOT NULL CHECK (char_length(trim(content_markdown)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_case_notes_case ON public.case_notes(case_id, created_at DESC);

CREATE TRIGGER trg_case_notes_updated_at
  BEFORE UPDATE ON public.case_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 17. Investigation Reports
CREATE TABLE public.investigation_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.investigation_cases(id) ON DELETE CASCADE,
  generated_by UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  format TEXT NOT NULL CHECK (format IN ('markdown', 'json', 'html_print')),
  storage_path TEXT NOT NULL,
  summary_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_investigation_reports_case ON public.investigation_reports(case_id, created_at DESC);

-- 18. Persistent Background Jobs (Ingestion, Preprocessing, Graph, Reports, SHAP)
CREATE TABLE public.background_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  dataset_id UUID REFERENCES public.datasets(id) ON DELETE SET NULL,
  job_type TEXT NOT NULL CHECK (job_type IN ('dataset_ingestion', 'dataset_preprocessing', 'ml_training', 'ml_evaluation', 'graph_analytics', 'shap_explanation', 'report_generation')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
  progress_pct SMALLINT NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  result_summary JSONB,
  error_message TEXT,
  retry_count SMALLINT NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_background_jobs_owner ON public.background_jobs(owner_id, status, created_at DESC);

CREATE TRIGGER trg_background_jobs_updated_at
  BEFORE UPDATE ON public.background_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 19. Immutable Audit Logs
CREATE TABLE public.audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_logs_actor ON public.audit_logs(actor_id, created_at DESC);
