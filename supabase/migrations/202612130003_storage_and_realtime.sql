-- =============================================================================
-- FraudGraph AI — Migration 0003: Private Storage Buckets & Selective Realtime
-- =============================================================================

-- 1. Create Private Storage Buckets (public = false)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('datasets', 'datasets', false, 47185920, ARRAY['text/csv', 'application/csv', 'application/octet-stream', 'application/vnd.apache.parquet']),
  ('models', 'models', false, 104857600, ARRAY['application/octet-stream']),
  ('evidence', 'evidence', false, 10485760, ARRAY['image/png', 'image/jpeg', 'application/pdf', 'application/json', 'text/plain', 'text/csv']),
  ('reports', 'reports', false, 10485760, ARRAY['text/markdown', 'text/plain', 'application/json', 'text/html', 'application/pdf'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Storage RLS Policies on storage.objects
-- Path convention for user-owned objects: "<user_id>/<filename>"

-- datasets bucket: owner read/insert/update/delete (upsert requires SELECT + INSERT + UPDATE)
CREATE POLICY storage_datasets_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'datasets' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY storage_datasets_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'datasets' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY storage_datasets_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'datasets' AND (storage.foldername(name))[1] = (select auth.uid())::text)
  WITH CHECK (bucket_id = 'datasets' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY storage_datasets_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'datasets' AND (storage.foldername(name))[1] = (select auth.uid())::text);

-- evidence bucket: owner read/insert/update/delete
CREATE POLICY storage_evidence_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'evidence' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY storage_evidence_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'evidence' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY storage_evidence_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'evidence' AND (storage.foldername(name))[1] = (select auth.uid())::text)
  WITH CHECK (bucket_id = 'evidence' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY storage_evidence_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'evidence' AND (storage.foldername(name))[1] = (select auth.uid())::text);

-- reports bucket: owner read/delete only (generated strictly by backend service_role)
CREATE POLICY storage_reports_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'reports' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY storage_reports_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'reports' AND (storage.foldername(name))[1] = (select auth.uid())::text);

-- models bucket: NO direct client INSERT/UPDATE/DELETE/SELECT (trusted server-side service_role only)

-- 3. Selective Supabase Realtime Publication
-- Deliberately excludes high-volume transactions and predictions tables.
ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.replay_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.ml_experiments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.investigation_cases;
ALTER PUBLICATION supabase_realtime ADD TABLE public.background_jobs;
