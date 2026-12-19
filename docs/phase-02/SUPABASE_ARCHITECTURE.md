# FraudGraph AI — Supabase Integration Architecture

**Document ID:** `FG-P2-DOC-10`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Verified Platform Limits Reference:** Supabase Free Tier vs. Pro Tier (documented in Phase 1 & verified in Phase 2).  

---

## 1. Service Responsibilities & Credential Boundaries

| Supabase Service | Role in FraudGraph AI | Client Access (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) | Server Access (`SUPABASE_SECRET_KEY` / `DATABASE_URL`) |
|---|---|---|---|
| **PostgreSQL** | Authoritative store for operational transactions, accounts, predictions, alerts, cases, notes, evidence, ML experiments, models, user preferences | Scoped RLS queries only (or via FastAPI endpoints) | FastAPI async pool (Supavisor) for ML ingestion, scoring, and admin/service jobs |
| **Auth** | Registration, sign-in, password reset, JWT issuance & refresh | `@supabase/ssr` browser/Next.js middleware session cookies | FastAPI verifies incoming Bearer JWTs cleanly on every protected route |
| **Storage** | Private buckets for uploaded datasets (within tier cap), `.joblib` model artifacts, case evidence files, and generated reports | **No direct public reads**; requests short-lived signed URLs via authorized API | FastAPI validates uploads, stores `.joblib`/reports, issues signed URLs after RLS ownership check |
| **Realtime** | Live updates for `alerts`, `replay_sessions`, `ml_experiments` (job status), and `investigation_cases` | Subscribes to filtered channels while page is mounted; unsubscribes on unmount | Triggered selectively by PostgreSQL WAL inserts/updates on low-volume operational tables |

---

## 2. Database & Storage Quota Management Strategy

Because `.env` links to a Supabase project whose tier (Free vs. Pro) is not yet confirmed by the user:
- **PostgreSQL Free-Tier Ceiling (500 MB DB, 7-day inactivity pause):**
  - Never load all 5.08M `HI-Small` rows into Supabase PostgreSQL.
  - Design ingestion around a **bounded operational slice** (e.g., 100,000–200,000 contiguous multi-day transactions + ~40,000–100,000 active accounts + predictions/alerts/cases), estimated at **~90–160 MB including B-tree indexes**—safely under 500 MB.
- **Storage Free-Tier Ceiling (1 GB total, 50 MB single upload):**
  - Enforce a `45 MB` safety cap for direct browser-to-Supabase-Storage dataset uploads when on Free Tier; support local/server-side `HI-Small` Parquet ingestion in FastAPI for the 453.6 MiB benchmark file.
  - Four **private** buckets: `datasets`, `models`, `evidence`, `reports`.
- **Realtime Free-Tier Ceiling (200 concurrent connections, 2M messages/month, 100 msgs/sec):**
  - **Enable Realtime ONLY on:** `alerts`, `replay_sessions`, `ml_experiments`, `investigation_cases`.
  - **Do NOT enable Postgres Changes Realtime on `transactions` or `predictions`** during batch/replay ingestion; replay pushes batch progress ticks via `replay_sessions` + individual `alerts` so 100k replayed transactions generate hundreds of Realtime events instead of 100,000+.

---

## 3. Authentication & Session Lifecycle

1. **Routes:** `/login`, `/register`, `/forgot-password`, `/auth/callback` (Next.js App Router).
2. **Protection:** Next.js `middleware.ts` refreshes Supabase SSR session tokens and redirects unauthenticated requests from `/dashboard`, `/monitor`, `/graph`, `/accounts`, `/alerts`, `/cases`, `/ml-lab`, `/settings` to `/login`.
3. **Profile Sync:** PostgreSQL trigger `on_auth_user_created` automatically creates a corresponding row in `public.user_profiles` and `public.user_preferences` on user signup—eliminating manual sync bugs and avoiding unnecessary admin user-management panels.
4. **Realtime Lifecycle:** Custom React hook `useRealtimeSubscription` attaches channel listeners on mount, enforces exponential backoff reconnection on socket drop, displays a subtle connectivity badge (`Live` / `Reconnecting`), and calls `supabase.removeChannel(channel)` on cleanup.
