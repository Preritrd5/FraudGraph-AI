# FraudGraph AI — Supabase Integration Report

**Document ID:** `FG-P4-DOC-01`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  
**Target Project Ref:** `wraplivqioyxmxguwxxu` (`https://wraplivqioyxmxguwxxu.supabase.co`, AWS `ap-southeast-2`)  

---

## 1. Integration Scope & Credential Verification

Supabase is integrated as the single authoritative persistence, authentication, file storage, and real-time platform using the existing credentials in `.env` (names and values preserved intact without modification or exposure):
- **Frontend (`@supabase/ssr` + `@supabase/supabase-js`):** Uses exclusively `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` via `createBrowserClient`, `createServerClient`, and `middleware.ts`.
- **Backend (`asyncpg` + `supabase-py` + `PyJWT`):** Uses `DATABASE_URL` (with automatic Supavisor IPv4 session pooler fallback `aws-0-ap-southeast-2.pooler.supabase.com:5432` when `db.<ref>.supabase.co` resolves only IPv6 on an IPv4 network), `SUPABASE_PROJECT_ID`, and server-only `SUPABASE_SECRET_KEY`.

---

## 2. Verified Live Service Status

| Supabase Service | Verification Evidence | Status |
|---|---|---|
| **PostgreSQL 17.12** | 3 versioned migrations applied; 19 tables, 50 public indexes, triggers verified via `asyncpg` + Supavisor | **Operational** |
| **Auth (GoTrue + ES256 JWKS)** | Ephemeral registration/sign-in, `handle_new_user` trigger, Next.js SSR middleware guard, FastAPI `ES256` JWKS verification (`leeway=10`), password-reset UI | **Operational** |
| **Storage (Private Buckets)** | 4 private buckets (`datasets`, `models`, `evidence`, `reports`), signed upload/download URLs, cross-user `403` isolation, controlled deletion verified | **Operational** |
| **Realtime (`supabase_realtime`)** | Selective publication (`alerts`, `replay_sessions`, `ml_experiments`, `investigation_cases`, `background_jobs`); live `INSERT` WAL delivery verified (`1052.0 ms`) with zero cross-user leakage | **Operational** |
