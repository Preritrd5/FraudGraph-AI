-- =============================================================================
-- FraudGraph AI — Migration 0002: Auth Profile Sync & Row Level Security (RLS)
-- Security Standards:
--   - RLS enabled on all 19 public tables
--   - TO authenticated / TO anon explicit role targeting (no deprecated auth.role())
--   - (select auth.uid()) initPlan caching
--   - UPDATE policies include both USING and WITH CHECK
--   - Client writes strictly blocked on predictions, ml_*, accounts, transactions, alerts INSERT, audit_logs
-- =============================================================================

-- 1. Automatic Auth User -> Profile & Preferences Sync Trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  derived_name TEXT;
BEGIN
  derived_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Investigator'
  );

  INSERT INTO public.user_profiles (id, email, display_name)
  VALUES (NEW.id, COALESCE(NEW.email, NEW.id::text || '@local.invalid'), left(derived_name, 120))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Revoke default anonymous Data API access & grant explicit least-privilege table grants
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

GRANT SELECT, INSERT, UPDATE ON public.user_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_preferences TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.datasets TO authenticated;
GRANT SELECT ON public.accounts, public.transactions, public.graph_snapshots TO authenticated;
GRANT SELECT ON public.ml_experiments, public.ml_models, public.ml_evaluations, public.predictions TO authenticated;
GRANT SELECT, UPDATE ON public.alerts TO authenticated;
GRANT SELECT, INSERT ON public.human_reviews TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.replay_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.investigation_cases TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.case_evidence TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.case_notes TO authenticated;
GRANT SELECT, INSERT ON public.investigation_reports TO authenticated;
GRANT SELECT, INSERT ON public.background_jobs TO authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;

-- Ensure service_role retains full server-side access
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- 3. Enable Row Level Security on 100% of public tables
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.datasets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ml_experiments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ml_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ml_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.human_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.replay_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.graph_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investigation_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investigation_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.background_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies

-- user_profiles: strict self isolation
CREATE POLICY user_profiles_select_own ON public.user_profiles
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = id);

CREATE POLICY user_profiles_insert_own ON public.user_profiles
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY user_profiles_update_own ON public.user_profiles
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- user_preferences: strict self CRUD
CREATE POLICY user_preferences_select_own ON public.user_preferences
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY user_preferences_insert_own ON public.user_preferences
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY user_preferences_update_own ON public.user_preferences
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY user_preferences_delete_own ON public.user_preferences
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- datasets: read shared synthetic OR own datasets; mutate strictly own datasets
CREATE POLICY datasets_select_accessible ON public.datasets
  FOR SELECT TO authenticated
  USING (is_shared = true OR uploaded_by = (select auth.uid()));

CREATE POLICY datasets_insert_own ON public.datasets
  FOR INSERT TO authenticated
  WITH CHECK (uploaded_by = (select auth.uid()) AND is_shared = false);

CREATE POLICY datasets_update_own ON public.datasets
  FOR UPDATE TO authenticated
  USING (uploaded_by = (select auth.uid()))
  WITH CHECK (uploaded_by = (select auth.uid()));

CREATE POLICY datasets_delete_own ON public.datasets
  FOR DELETE TO authenticated
  USING (uploaded_by = (select auth.uid()));

-- Shared/dataset-scoped read-only analytical entities (writes strictly via service_role)
CREATE POLICY accounts_select_accessible ON public.accounts
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.datasets d
    WHERE d.id = dataset_id AND (d.is_shared = true OR d.uploaded_by = (select auth.uid()))
  ));

CREATE POLICY transactions_select_accessible ON public.transactions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.datasets d
    WHERE d.id = dataset_id AND (d.is_shared = true OR d.uploaded_by = (select auth.uid()))
  ));

CREATE POLICY graph_snapshots_select_accessible ON public.graph_snapshots
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.datasets d
    WHERE d.id = dataset_id AND (d.is_shared = true OR d.uploaded_by = (select auth.uid()))
  ));

-- ML experiments, models, evaluations, predictions: read-only to authorized dataset users; writes strictly server-side
CREATE POLICY ml_experiments_select_accessible ON public.ml_experiments
  FOR SELECT TO authenticated
  USING (created_by = (select auth.uid()) OR EXISTS (
    SELECT 1 FROM public.datasets d WHERE d.id = dataset_id AND d.is_shared = true
  ));

CREATE POLICY ml_models_select_accessible ON public.ml_models
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.ml_experiments e
    JOIN public.datasets d ON d.id = e.dataset_id
    WHERE e.id = experiment_id AND (e.created_by = (select auth.uid()) OR d.is_shared = true)
  ));

CREATE POLICY ml_evaluations_select_accessible ON public.ml_evaluations
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.ml_models m
    JOIN public.ml_experiments e ON e.id = m.experiment_id
    JOIN public.datasets d ON d.id = e.dataset_id
    WHERE m.id = model_id AND (e.created_by = (select auth.uid()) OR d.is_shared = true)
  ));

CREATE POLICY predictions_select_accessible ON public.predictions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.transactions t
    JOIN public.datasets d ON d.id = t.dataset_id
    WHERE t.id = transaction_id AND (d.is_shared = true OR d.uploaded_by = (select auth.uid()))
  ));

-- alerts: read accessible dataset alerts; triage updates only by assigned/authenticated investigator; INSERT blocked for clients
CREATE POLICY alerts_select_accessible ON public.alerts
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.datasets d
    WHERE d.id = dataset_id AND (d.is_shared = true OR d.uploaded_by = (select auth.uid()))
  ));

CREATE POLICY alerts_update_triage ON public.alerts
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.datasets d
    WHERE d.id = dataset_id AND (d.is_shared = true OR d.uploaded_by = (select auth.uid()))
  ))
  WITH CHECK (assigned_to IS NULL OR assigned_to = (select auth.uid()));

-- human_reviews: strict reviewer ownership
CREATE POLICY human_reviews_select_own ON public.human_reviews
  FOR SELECT TO authenticated
  USING (reviewer_id = (select auth.uid()));

CREATE POLICY human_reviews_insert_own ON public.human_reviews
  FOR INSERT TO authenticated
  WITH CHECK (reviewer_id = (select auth.uid()));

-- replay_sessions: strict user ownership
CREATE POLICY replay_sessions_select_own ON public.replay_sessions
  FOR SELECT TO authenticated
  USING (initiated_by = (select auth.uid()));

CREATE POLICY replay_sessions_insert_own ON public.replay_sessions
  FOR INSERT TO authenticated
  WITH CHECK (initiated_by = (select auth.uid()));

CREATE POLICY replay_sessions_update_own ON public.replay_sessions
  FOR UPDATE TO authenticated
  USING (initiated_by = (select auth.uid()))
  WITH CHECK (initiated_by = (select auth.uid()));

CREATE POLICY replay_sessions_delete_own ON public.replay_sessions
  FOR DELETE TO authenticated
  USING (initiated_by = (select auth.uid()));

-- investigation_cases & children: strict owner isolation
CREATE POLICY cases_select_own ON public.investigation_cases
  FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()));

CREATE POLICY cases_insert_own ON public.investigation_cases
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()));

CREATE POLICY cases_update_own ON public.investigation_cases
  FOR UPDATE TO authenticated
  USING (owner_id = (select auth.uid()))
  WITH CHECK (owner_id = (select auth.uid()));

CREATE POLICY cases_delete_own ON public.investigation_cases
  FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()));

CREATE POLICY case_evidence_select_own ON public.case_evidence
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.investigation_cases c
    WHERE c.id = case_id AND c.owner_id = (select auth.uid())
  ));

CREATE POLICY case_evidence_insert_own ON public.case_evidence
  FOR INSERT TO authenticated
  WITH CHECK (
    added_by = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.investigation_cases c
      WHERE c.id = case_id AND c.owner_id = (select auth.uid())
    )
  );

CREATE POLICY case_evidence_delete_own ON public.case_evidence
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.investigation_cases c
    WHERE c.id = case_id AND c.owner_id = (select auth.uid())
  ));

CREATE POLICY case_notes_select_own ON public.case_notes
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.investigation_cases c
    WHERE c.id = case_id AND c.owner_id = (select auth.uid())
  ));

CREATE POLICY case_notes_insert_own ON public.case_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.investigation_cases c
      WHERE c.id = case_id AND c.owner_id = (select auth.uid())
    )
  );

CREATE POLICY case_notes_update_own ON public.case_notes
  FOR UPDATE TO authenticated
  USING (author_id = (select auth.uid()))
  WITH CHECK (author_id = (select auth.uid()));

CREATE POLICY case_notes_delete_own ON public.case_notes
  FOR DELETE TO authenticated
  USING (author_id = (select auth.uid()));

CREATE POLICY investigation_reports_select_own ON public.investigation_reports
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.investigation_cases c
    WHERE c.id = case_id AND c.owner_id = (select auth.uid())
  ));

CREATE POLICY investigation_reports_insert_own ON public.investigation_reports
  FOR INSERT TO authenticated
  WITH CHECK (
    generated_by = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.investigation_cases c
      WHERE c.id = case_id AND c.owner_id = (select auth.uid())
    )
  );

-- background_jobs: strict owner isolation; client can queue jobs only (status transitions via backend service_role)
CREATE POLICY background_jobs_select_own ON public.background_jobs
  FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()));

CREATE POLICY background_jobs_insert_queued_own ON public.background_jobs
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()) AND status = 'queued' AND progress_pct = 0);

-- audit_logs: append-only (select own actor logs; mutations strictly via service_role)
CREATE POLICY audit_logs_select_own ON public.audit_logs
  FOR SELECT TO authenticated
  USING (actor_id = (select auth.uid()));
