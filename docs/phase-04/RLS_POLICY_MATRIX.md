# FraudGraph AI — Row Level Security (RLS) Policy Matrix

**Document ID:** `FG-P4-DOC-05`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  

---

## 1. Access Model & Policy Principles
- `anon` role has **zero** table grants (`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon`).
- All 19 `public` tables have `ENABLE ROW LEVEL SECURITY`.
- Policies use explicit `TO authenticated` targeting (never deprecated `auth.role()`), `(select auth.uid())` initPlan caching, and both `USING` and `WITH CHECK` on `UPDATE`.

## 2. Verified Policy Matrix

| Table | `anon` | `authenticated` SELECT | `authenticated` INSERT | `authenticated` UPDATE | `authenticated` DELETE |
|---|---|---|---|---|---|
| `user_profiles` | Denied | Own row (`id = auth.uid()`) | Own row (`id = auth.uid()`) | Own row (`USING` + `WITH CHECK`) | Denied |
| `user_preferences` | Denied | Own row (`user_id = auth.uid()`) | Own row | Own row | Own row |
| `datasets` | Denied | `is_shared = true OR uploaded_by = auth.uid()` | Own (`uploaded_by = auth.uid() AND is_shared = false`) | Own (`uploaded_by = auth.uid()`) | Own (`uploaded_by = auth.uid()`) |
| `accounts`, `transactions`, `graph_snapshots` | Denied | Linked to shared or own dataset | **Denied** (`service_role` only) | **Denied** | **Denied** |
| `ml_experiments`, `ml_models`, `ml_evaluations`, `predictions` | Denied | Linked to shared dataset or creator | **Denied** (`service_role` only) | **Denied** | **Denied** |
| `alerts` | Denied | Linked to shared or own dataset | **Denied** (`service_role` only) | Triage (`assigned_to IS NULL OR = auth.uid()`) | **Denied** |
| `human_reviews` | Denied | Own (`reviewer_id = auth.uid()`) | Own (`reviewer_id = auth.uid()`) | Denied | Denied |
| `replay_sessions` | Denied | Own (`initiated_by = auth.uid()`) | Own | Own | Own |
| `investigation_cases` | Denied | Own (`owner_id = auth.uid()`) | Own | Own | Own |
| `case_evidence` | Denied | Parent case `owner_id = auth.uid()` | Own + parent case owner | Denied | Parent case owner |
| `case_notes` | Denied | Parent case `owner_id = auth.uid()` | Own + parent case owner | Author own | Author own |
| `investigation_reports` | Denied | Parent case `owner_id = auth.uid()` | Own + parent case owner | Denied | Denied |
| `background_jobs` | Denied | Own (`owner_id = auth.uid()`) | Own (`status='queued' AND progress_pct=0`) | **Denied** (`service_role` transitions) | Denied |
| `audit_logs` | Denied | Own (`actor_id = auth.uid()`) | **Denied** (`service_role` only) | **Denied** | **Denied** |
