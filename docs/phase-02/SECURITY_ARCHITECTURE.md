# FraudGraph AI — Security Architecture

**Document ID:** `FG-P2-DOC-14`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  

---

## 1. Threat Model & Defense-in-Depth Layers

| Layer | Security Control | Concrete Phase 4+ Implementation |
|---|---|---|
| **1. Credential & `.env` Protection** | Preserve all 8 existing `.env` keys untouched; zero exposure in code/bundles/logs/GitHub | `.gitignore` blocks `.env*`; `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `GEMINI_API_KEY` loaded solely in FastAPI/server env; frontend reads only `NEXT_PUBLIC_*` keys |
| **2. Authentication** | Supabase Auth (`@supabase/ssr`) HTTP-only session cookies + Next.js middleware redirect guard | Unauthenticated requests to command-center routes redirect to `/login`; API calls require `Authorization: Bearer <jwt>` |
| **3. Server-Side JWT Validation** | FastAPI cryptographic verification of Supabase JWT signature, expiry (`exp`), audience, and `sub` UUID | Custom FastAPI `get_current_user` dependency extracts trusted `user_id` exclusively from verified JWT—never from request bodies |
| **4. Row Level Security (RLS)** | RLS enabled on all 16 PostgreSQL tables (`DATABASE_SCHEMA_DESIGN.md`) | `anon` has zero table access; `user_preferences`, `investigation_cases`, `case_notes`, `case_evidence`, `investigation_reports` isolate rows by `auth.uid()`; operational ML/tx tables allow `authenticated` `SELECT` and restrict mutations to `service_role` |
| **5. Input Validation & SQLi Defense** | Strict Pydantic v2 validation + parameterized asyncpg/SQLAlchemy/Supabase queries | Max page sizes (`<=200`), bounded `hops (1..3)`, `max_nodes (<=1500)`, regex-validated account IDs, zero string-interpolated SQL |
| **6. XSS & Export Injection Defense** | React auto-escaping + sanitized markdown rendering (`rehype-sanitize` / DOMPurify) for investigator notes | Block raw HTML/script execution in `case_notes`; prefix CSV-like cells starting with `=,+,-,@` if exported |
| **7. CORS & Security Headers** | Strict FastAPI `CORSMiddleware` allowlist (`NEXT_PUBLIC_APP_URL` only) + Next.js CSP / `X-Frame-Options: DENY` / `X-Content-Type-Options: nosniff` | Reject wildcard `*` origins with credentials |
| **8. Rate Limiting** | Per-user / per-IP token-bucket rate limits (FastAPI `slowapi` / in-process limiter) | Stricter limits on `/ml/experiments/train`, `/datasets/upload`, `/xai/.../shap`, `/xai/.../narrative`, and `/inference/score` |
| **9. Upload & Model Artifact Safety** | Strict MIME/extension/size checks on dataset/evidence uploads; **never deserialize untrusted `.joblib`/pickle uploads** | `.joblib` pipelines are written strictly by backend training workers and verified via SHA-256 digest against `ml_models` before `joblib.load()` |
| **10. Private Storage Access** | All 4 Supabase buckets (`datasets`, `models`, `evidence`, `reports`) set `public = false` | Served via short-lived (60s–300s) signed URLs only after verifying case ownership / auth |
| **11. Error Hygiene & Audit Trails** | Generic structured error JSON (`request_id`) + append-only `audit_logs` | Zero tracebacks, SQL errors, or filesystem paths leaked; `audit_logs` denies `UPDATE`/`DELETE` |
| **12. Dependency & Data Privacy** | `pip-audit` + `npm audit` gates in Phase 9; 100% synthetic/public data policy | Never ingest real banking PII |
