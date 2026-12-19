-- =============================================================================
-- FraudGraph AI — Migration 0004 (Phase 8): Explainable AI & Investigation Workspace
-- Non-destructive additive extensions supporting versioned explanations, expanded
-- human verification states, complete case lifecycle/linking/revisions/audit,
-- server-side PDF investigation reports, strict owner RLS, and Realtime events.
-- =============================================================================

-- 1. Versioned Explainable AI Records (PostgreSQL authoritative cache + versioning)
CREATE TABLE IF NOT EXISTS public.prediction_explanations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prediction_id UUID NOT NULL REFERENCES public.predictions(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  model_id UUID NOT NULL REFERENCES public.ml_models(id) ON DELETE CASCADE,
  dataset_id UUID NOT NULL REFERENCES public.datasets(id) ON DELETE CASCADE,
  requested_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  explanation_version TEXT NOT NULL DEFAULT 'xai-v1',
  methodology TEXT NOT NULL DEFAULT 'ocsvm_stat_sensitivity_graph_v1',
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  prediction_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  statistical_evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  model_sensitivity_evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  shap_evidence JSONB,
  behavioural_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  graph_evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
  historical_reference_ts TIMESTAMPTZ,
  computation_runtime_ms DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (computation_runtime_ms >= 0),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_pred_expl_version UNIQUE (prediction_id, methodology, explanation_version)
);

CREATE INDEX IF NOT EXISTS idx_pred_expl_tx ON public.prediction_explanations(transaction_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pred_expl_pred ON public.prediction_explanations(prediction_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_pred_expl_updated_at ON public.prediction_explanations;
CREATE TRIGGER trg_pred_expl_updated_at
  BEFORE UPDATE ON public.prediction_explanations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.prediction_explanations ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.prediction_explanations TO authenticated;

DROP POLICY IF EXISTS pred_expl_select_accessible ON public.prediction_explanations;
CREATE POLICY pred_expl_select_accessible ON public.prediction_explanations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.datasets d
      WHERE d.id = dataset_id AND (d.is_shared = true OR d.uploaded_by = (select auth.uid()))
    )
  );

-- 2. Human Reviews Extensions (Preserving existing verdicts + adding rich review outcomes & audit fields)
ALTER TABLE public.human_reviews
  ADD COLUMN IF NOT EXISTS review_status TEXT,
  ADD COLUMN IF NOT EXISTS previous_alert_status TEXT,
  ADD COLUMN IF NOT EXISTS next_alert_status TEXT,
  ADD COLUMN IF NOT EXISTS evidence_references JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS linked_case_id UUID REFERENCES public.investigation_cases(id) ON DELETE SET NULL;

ALTER TABLE public.human_reviews DROP CONSTRAINT IF EXISTS human_reviews_verdict_check;
ALTER TABLE public.human_reviews ADD CONSTRAINT human_reviews_verdict_check
  CHECK (verdict IN (
    'confirmed_suspicious', 'false_positive', 'uncertain',
    'pending_review', 'under_review', 'suspicious_further_investigation',
    'no_suspicious_evidence', 'inconclusive', 'review_completed'
  ));

CREATE INDEX IF NOT EXISTS idx_human_reviews_alert_ts ON public.human_reviews(alert_id, created_at DESC);

-- 3. Investigation Cases Extensions (Complete lifecycle statuses + objective + closure/archive metadata)
ALTER TABLE public.investigation_cases
  ADD COLUMN IF NOT EXISTS objective TEXT,
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS closure_reason TEXT,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

ALTER TABLE public.investigation_cases DROP CONSTRAINT IF EXISTS investigation_cases_status_check;
ALTER TABLE public.investigation_cases ADD CONSTRAINT investigation_cases_status_check
  CHECK (status IN (
    'open', 'under_investigation', 'in_review', 'pending_review',
    'escalated', 'resolved', 'closed', 'archived',
    'closed_confirmed', 'closed_false_positive'
  ));

-- 4. Multi-Entity Case Link Tables (Alerts, Accounts, Transactions)
CREATE TABLE IF NOT EXISTS public.case_linked_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.investigation_cases(id) ON DELETE CASCADE,
  alert_id UUID NOT NULL REFERENCES public.alerts(id) ON DELETE CASCADE,
  linked_by UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_case_linked_alert UNIQUE (case_id, alert_id)
);

CREATE TABLE IF NOT EXISTS public.case_linked_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.investigation_cases(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'subject',
  linked_by UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_case_linked_account UNIQUE (case_id, account_id)
);

CREATE TABLE IF NOT EXISTS public.case_linked_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.investigation_cases(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  linked_by UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_case_linked_tx UNIQUE (case_id, transaction_id)
);

CREATE INDEX IF NOT EXISTS idx_case_linked_alerts_case ON public.case_linked_alerts(case_id);
CREATE INDEX IF NOT EXISTS idx_case_linked_accounts_case ON public.case_linked_accounts(case_id);
CREATE INDEX IF NOT EXISTS idx_case_linked_tx_case ON public.case_linked_transactions(case_id);

ALTER TABLE public.case_linked_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_linked_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_linked_transactions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.case_linked_alerts TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.case_linked_accounts TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.case_linked_transactions TO authenticated;

DROP POLICY IF EXISTS case_linked_alerts_owner ON public.case_linked_alerts;
CREATE POLICY case_linked_alerts_owner ON public.case_linked_alerts
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.investigation_cases c WHERE c.id = case_id AND c.owner_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.investigation_cases c WHERE c.id = case_id AND c.owner_id = (select auth.uid())) AND linked_by = (select auth.uid()));

DROP POLICY IF EXISTS case_linked_accounts_owner ON public.case_linked_accounts;
CREATE POLICY case_linked_accounts_owner ON public.case_linked_accounts
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.investigation_cases c WHERE c.id = case_id AND c.owner_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.investigation_cases c WHERE c.id = case_id AND c.owner_id = (select auth.uid())) AND linked_by = (select auth.uid()));

DROP POLICY IF EXISTS case_linked_tx_owner ON public.case_linked_transactions;
CREATE POLICY case_linked_tx_owner ON public.case_linked_transactions
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.investigation_cases c WHERE c.id = case_id AND c.owner_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.investigation_cases c WHERE c.id = case_id AND c.owner_id = (select auth.uid())) AND linked_by = (select auth.uid()));

-- 5. Case Evidence Provenance Extensions
ALTER TABLE public.case_evidence
  ADD COLUMN IF NOT EXISTS dataset_version TEXT,
  ADD COLUMN IF NOT EXISTS model_version TEXT,
  ADD COLUMN IF NOT EXISTS historical_context JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS integrity_sha256 TEXT;

ALTER TABLE public.case_evidence DROP CONSTRAINT IF EXISTS case_evidence_evidence_type_check;
ALTER TABLE public.case_evidence ADD CONSTRAINT case_evidence_evidence_type_check
  CHECK (evidence_type IN (
    'transaction', 'account', 'alert', 'prediction',
    'statistical_explanation', 'model_explanation',
    'graph_finding', 'graph_snapshot', 'note', 'file'
  ));

CREATE UNIQUE INDEX IF NOT EXISTS uq_case_evidence_ref
  ON public.case_evidence(case_id, evidence_type, reference_id)
  WHERE reference_id IS NOT NULL;

-- 6. Investigator Note Revisions (Preserves edit history without erasing prior content)
CREATE TABLE IF NOT EXISTS public.case_note_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id UUID NOT NULL REFERENCES public.case_notes(id) ON DELETE CASCADE,
  case_id UUID NOT NULL REFERENCES public.investigation_cases(id) ON DELETE CASCADE,
  editor_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  previous_content TEXT NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  edited_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_case_note_revs_note ON public.case_note_revisions(note_id, revision_number DESC);
ALTER TABLE public.case_note_revisions ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.case_note_revisions TO authenticated;

DROP POLICY IF EXISTS case_note_revs_select_own ON public.case_note_revisions;
CREATE POLICY case_note_revs_select_own ON public.case_note_revisions
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.investigation_cases c WHERE c.id = case_id AND c.owner_id = (select auth.uid())));

-- 7. Append-Only Case History Events (Server-controlled trusted investigation timeline)
CREATE TABLE IF NOT EXISTS public.case_history_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES public.investigation_cases(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_case_history_case_ts ON public.case_history_events(case_id, created_at DESC);
ALTER TABLE public.case_history_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.case_history_events TO authenticated;

DROP POLICY IF EXISTS case_history_select_own ON public.case_history_events;
CREATE POLICY case_history_select_own ON public.case_history_events
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.investigation_cases c WHERE c.id = case_id AND c.owner_id = (select auth.uid())));

-- 8. Investigation Reports PDF Versioning & Integrity Extensions
ALTER TABLE public.investigation_reports
  ADD COLUMN IF NOT EXISTS report_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('queued', 'generating', 'completed', 'failed')),
  ADD COLUMN IF NOT EXISTS file_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS file_size_bytes BIGINT,
  ADD COLUMN IF NOT EXISTS evidence_snapshot_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS error_message TEXT;

ALTER TABLE public.investigation_reports DROP CONSTRAINT IF EXISTS investigation_reports_format_check;
ALTER TABLE public.investigation_reports ADD CONSTRAINT investigation_reports_format_check
  CHECK (format IN ('pdf', 'markdown', 'json', 'html_print'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_case_report_version
  ON public.investigation_reports(case_id, format, report_version);

-- 9. Selective Realtime Additions for Phase 8 (Safe idempotent registration)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['case_evidence', 'case_notes', 'investigation_reports', 'prediction_explanations', 'case_history_events'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
