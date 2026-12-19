# FraudGraph AI — Security Verification Report

**Document ID:** `FG-P4-DOC-10`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  

---

## 1. Implemented Security Controls & Empirical Verification

| Control | Implementation & Verification Result |
|---|---|
| **`.env` & Credential Hygiene** | Existing `.env` preserved untouched (`999` bytes). Zero secrets printed in logs, API responses, or docs. Scanned all 33 compiled Next.js `.next/static` JS chunks: `0` secret values or server env var names (`SUPABASE_SECRET_KEY`, `DATABASE_URL`, `GEMINI_API_KEY`); only `@supabase/supabase-js`'s built-in `a.startsWith("sb_secret_")` safety guard appeared in SDK library code. |
| **Server-Side JWT Verification** | `ES256` JWKS cryptographic signature, `iss`, `aud="authenticated"`, `exp` (`leeway=10`), and `is_anonymous` rejection verified via `test_protected_routes_reject_missing_token` and `test_protected_route_rejects_forged_jwt` (`401`). |
| **Row Level Security (19/19 Tables)** | Verified via live two-user integration suite (`User A` vs `User B` vs `anon`): `anon` raises `42501 permission denied`; `User B` receives `0` rows on `User A`'s cases, profiles, preferences, and cannot tamper (`UPDATE`/`DELETE` return `0` rows); direct client inserts into `audit_logs`, `ml_models`, and `predictions` rejected. |
| **Storage Path Ownership & Isolation** | Private buckets (`public = false`); `models` bucket excluded from client signed-URL endpoints; `User B` requesting `User A`'s dataset signed URL rejected with `HTTP 403`. |
| **Realtime Authorization** | `User B` subscribed to `background_jobs` received `0` WAL events when `User A` inserted a private job row. |
| **CORS & Security Headers** | Strict `cors_origins` allowlist (`NEXT_PUBLIC_APP_URL` + localhost dev); `X-Content-Type-Options: nosniff` & `X-Request-ID` verified. |
| **Rate Limiting & Input Validation** | Sliding-window rate limiters (`30/60s` writes, `20/60s` storage) + Pydantic regex/range checks; safe parameterized `asyncpg` `$1, $2` queries only. |
| **Open Dependency Note (`pip-audit`)** | `starlette==0.46.2` transitive advisories from `fastapi==0.115.14` remain tracked in `RISK_REGISTER.md` for non-destructive FastAPI patch evaluation prior to production deployment. |
