# FraudGraph AI — Hosting Platform Research & Evaluation

**Document ID:** `FG-P10-01` | **Phase:** 10/10 | **Deployment Status:** Actual Production Deployment **POSTPONED**

---

## 1. Comparative Platform Evaluation

| Component | Recommended Provider | Evaluated Tier & Cost | Key Capabilities & Fit | Rejected Alternatives |
|---|---|---|---|---|
| **Frontend (`Next.js 16.5.1`)** | **Vercel** | Hobby (`$0` non-commercial) / **Pro (`$20/mo`)** | Zero-config Next.js App Router SSR/ISR, Edge CDN, instant preview rollbacks | Hosting Next.js SSR inside FastAPI container (loses Edge caching & increases Python RAM overhead) |
| **Backend (`FastAPI + Scikit-learn + NetworkX`)** | **Render** *(Primary)* / **Railway** *(Alt)* | Render Starter (`$7/mo`, `512 MB`) / **Standard (`$25/mo`, `2 GB`)** / **Pro (`$85/mo`, `4 GB`)**; Railway Hobby (`$5/mo`) / Pro (`$20/mo + usage`) | Continuous stateful Python process preserving `.joblib` model cache, warm `NetworkX MultiDiGraph` (~200–350 MB RSS), async replay tasks & ReportLab PDF generation | **Vercel Serverless Functions / AWS Lambda** — cold-start latency, 250 MB bundle ceiling, and short timeout limits make NetworkX & KernelSHAP infeasible |
| **Database, Auth, Storage, Realtime** | **Supabase** | Free (`$0`, `500 MB DB`, `1 GB Storage`, 7d idle pause) / **Pro (`$25/mo`, `8 GB DB`, `100 GB Storage`, no pause)** | Managed PostgreSQL `17.12` with RLS, ES256 JWKS Auth, Private Buckets & WAL Realtime | Migrating off Supabase violates project architecture governance |

## 2. Latency & Regional Placement Analysis

- Measured from Windows local development against remote Supabase Sydney (`aws-0-ap-southeast-2.pooler.supabase.com`): uncached SQL list routes take `~1.33–2.06s` primarily due to TCP+TLS WAN RTT across oceans (`api_latency_benchmarks.json`), while pre-warmed cached endpoints serve in **`2.52 ms` P50** (`/analytics/summary`).
- Co-locating the future Render FastAPI service in **`ap-southeast-2` (Sydney)** reduces PostgreSQL pooler round-trip latency to **`< 10 ms`**.
