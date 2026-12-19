# FraudGraph AI — Phase 8 Security & Performance Report

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace

---

## 1. Security & Integrity Controls Implemented

1. **Cross-User Isolation (`404`/`403` + PostgreSQL RLS):**
   - `_assert_case_owner()` verifies `c.owner_id = current_user.user_id` across every case, link, evidence, upload, note revision, timeline, report, and signed download route.
   - All `6` new tables enforce `ENABLE ROW LEVEL SECURITY` scoped with `(select auth.uid())`.
2. **Audit Log & History Immutability:**
   - `case_history_events`, `case_note_revisions`, `audit_logs`, and `prediction_explanations` grant strictly read (`SELECT`) access to `authenticated` clients—blocking arbitrary client-side insertion/deletion/tampering of audit trails or XAI outputs.
3. **Upload Safety & XSS Prevention:**
   - Evidence uploads whitelist 6 safe MIME types, sanitize filenames via strict regex, cap size at `10 MB`, hash contents with SHA-256, and automatically delete Storage objects on DB transaction rollback.
   - Investigator notes render as safe escaped text without `dangerouslySetInnerHTML`.
4. **Immutable Ground Truth & Credentials:**
   - Human reviews never overwrite `predictions` scores or `transactions.is_laundering` labels. Service-role keys remain strictly server-side.

---

## 2. Performance & Caching Architecture

- **Versioned XAI Cache (`prediction_explanations`):** Prevents recomputing explanations on repeated alert opens (`cached: true` flag surfaced).
- **Async KernelSHAP (`background_jobs`):** Offloads expensive `110–850 ms` `KernelExplainer` calls cleanly to async worker tasks (`POST /predictions/{id}/explain` with `async_job=true`).
- **Latency Profiling & Cross-User Live Stress Benchmarks:** Automated HTTP/browser timing sweep deferred pending post-implementation testing phase.
