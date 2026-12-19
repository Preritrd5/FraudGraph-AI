# FraudGraph AI — Backend Infrastructure Report

**Document ID:** `FG-P4-DOC-08`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  

---

## 1. Modular Backend Architecture (`backend/app/`)

| Module | File(s) | Responsibility |
|---|---|---|
| **Application Entrypoint** | `main.py` | FastAPI lifespan pool init/close, CORS allowlist, `X-Request-ID` & `X-Content-Type-Options` middleware, router registration |
| **Configuration & Errors** | `core/config.py`, `core/logging.py`, `core/errors.py` | Root `.env` loading with `SecretStr` wrapping, safe logging (no raw secrets/JWTs), standardized Starlette/FastAPI error envelopes |
| **PostgreSQL Access** | `db/postgres.py` | Bounded `asyncpg` pool (`min_size=1, max_size=8`, `statement_cache_size=0`), automatic Supavisor IPv4 pooler fallback when direct IPv6 fails |
| **Supabase Client** | `services/supabase_client.py` | Server-side `service_role` Storage client with explicit `25s` HTTP/Storage timeouts |
| **Audit Service** | `services/audit.py` | Append-only `audit_logs` writer for profile, preferences, dataset, and storage actions |
| **Security & Auth** | `security/auth.py`, `security/rate_limit.py` | `ES256` JWKS JWT verification (`leeway=10`), anonymous/role guards, sliding-window rate limiters (`30/60s` writes, `20/60s` storage) |
| **Pydantic Schemas** | `schemas/` (`health.py`, `profile.py`, `datasets.py`, `storage.py`, `jobs.py`) | Strict input validation, filename regex, SHA-256 regex, `45 MiB` upload caps |
| **API v1 Routers** | `api/v1/` (`health.py`, `auth.py`, `profile.py`, `datasets.py`, `storage.py`, `jobs.py`, `replay.py`) | Genuine foundational REST endpoints; ML/Graph/XAI modules preserved cleanly as Phase 5+ boundaries |
