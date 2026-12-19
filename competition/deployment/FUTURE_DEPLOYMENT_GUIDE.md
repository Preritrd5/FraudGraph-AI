# FraudGraph AI — Future Production Deployment & Rollback Guide

> **DEPLOYMENT STATUS:** Per explicit Phase 10 direction, **actual production deployment is POSTPONED** until separate authorization is provided. Zero public deployments, paid subscriptions, or production DNS changes were executed in Phase 10.

---

## 1. Recommended Production Split Architecture

Because FraudGraph AI loads a stateful Scikit-learn `.joblib` pipeline, compiles an in-memory `NetworkX MultiDiGraph`, executes `KernelSHAP` and `ReportLab` workers, and streams historical replay batches cleanly, Next.js frontend and Python FastAPI backend require **split deployment**:

- **Frontend Web Tier:** **Vercel Pro** (`$20/mo/seat`) hosting Next.js `16.5.1` SSR/App Router globally over TLS (`https://app.<domain>`), passing only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_API_URL`.
- **Compute / ML API Tier:** **Render Standard / Pro** (`$25–$85/mo`, `2 GB–4 GB` RAM, continuous non-sleeping Docker/Python process) OR **Railway Pro** (`$20/mo` base + usage) pinned to **AWS Sydney (`ap-southeast-2`)** alongside Supabase to drop DB RTT from `~200ms` (remote dev) to `<10ms`.
- **Database, Auth, Storage & Realtime:** **Supabase Pro** (`$25/mo`, `8 GB` PostgreSQL disk included vs `500 MB` Free Tier, automated daily backups, zero 7-day auto-pause).

## 2. Production Environment Variables Checklist (Names Only — Values Strictly Secret)

### Frontend Host (Vercel Project Settings)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_API_URL` *(e.g. `https://api.<domain>`)*

### Backend Container (Render / Railway Secrets Manager)
- `APP_ENV=production`
- `CORS_ALLOWED_ORIGINS` *(exact production `https://app.<domain>` origin — no wildcards)*
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_PROJECT_ID`
- `SUPABASE_SECRET_KEY` *(server-only — never exposed to Vercel)*
- `DATABASE_URL` *(prefer direct `aws-0-ap-southeast-2.pooler.supabase.com` URI with `?sslmode=require`)*
- `GEMINI_API_KEY` *(optional server-only)*

## 3. Pre-Launch & Rollback Protocol

1. **Before Cutover:** Verify Supabase Pro tier enabled (no pause), confirm migrations `202612130001..202612140001` parity, upload/verify active `.joblib` checksums inside private `models` bucket, set FastAPI workers `--workers 1` (single process keeps in-memory NetworkX & TTL cache coherent unless Redis cache added) with `>= 2 GB` RAM.
2. **Smoke Verification Post-Deploy:** Poll `GET /api/v1/health/ready` (`ml_model_loaded: true`, `graph_engine_ready: true`, `database_status: "healthy"`), sign in via `/login`, load `/graph`, open XAI drawer, export test PDF dossier, then clean test case.
3. **Instant Rollback:** Pin Vercel deployment alias to prior build + revert Render image tag / previous active `ml_models.is_active` UUID via PostgreSQL.
