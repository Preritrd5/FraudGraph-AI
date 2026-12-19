# FraudGraph AI — Hosting Platform Feasibility & Cost Comparison

*(Verified directly against official provider pricing pages during Phase 10 planning. Actual cloud deployment remains POSTPONED.)*

## 1. Platform Comparison Matrix

| Layer | Candidate Platform | Plan & Verified Price | Memory / Execution Specs | Verdict for FraudGraph AI |
|---|---|---|---|---|
| **Frontend (`Next.js 16`)** | **Vercel** *(Recommended)* | Hobby (`$0` non-commercial) / **Pro (`$20/mo`)** | Native Next.js App Router/SSR optimization, edge CDN, 1M edge requests / Pro telemetry | **Selected** for Next.js frontend once commercial/team SLA is needed. |
| **Frontend Alt** | Cloudflare Pages / Workers | Free (`$0`) / Paid (`$5/mo`) | Lightweight edge adapters (`@opennextjs/cloudflare`) | Viable alternative, requires OpenNext testing around `@supabase/ssr`. |
| **Backend (`FastAPI + ML`)** | **Render** *(Recommended)* | Free (`$0` — 512 MB RAM, sleeps 15m) / Starter (`$7/mo` — 512 MB) / **Standard (`$25/mo` — 2 GB)** / **Pro (`$85/mo` — 4 GB)** | Zero sleep on paid plans, predictable flat pricing, Docker/Python support | **Selected** (`Standard 2 GB` min, `Pro 4 GB` recommended) because NetworkX + OneClassSVM + pandas + SHAP exceeds 512 MB under load. |
| **Backend Alt** | **Railway** | Hobby (`$5/mo` usage credit) / **Pro (`$20/mo` + usage)** | Elastic RAM/CPU (`~$10/GB-mo`), persistent containers | Strong alternative; usage-based billing vs Render's flat RAM predictability. |
| **Backend Rejected** | Vercel Serverless Python | Included in Vercel | Short request timeout, ephemeral cold starts, bundle size limits | **Rejected** (`RSK-15`): cannot hold warm `MultiDiGraph` cache or run multi-minute replay/training tasks. |
| **Data / Auth / Storage** | **Supabase** | Free (`$0` — 500 MB DB, 1 GB Storage, pauses 7d idle) / **Pro (`$25/mo` — 8 GB DB, 100 GB Storage)** | Managed Postgres 17.12, Auth JWKS, Private Buckets, WAL Realtime | **Selected** (`Free` sufficient for offline dev slice at `266.16 MiB`; **`Pro $25/mo` mandatory** for production uptime & headroom). |

## 2. Monthly Cost Envelope Scenarios

- **Academic Evaluation / Sandbox Demo:** `$0/mo` (Local Next.js + Local FastAPI + Supabase Free Tier at `266.16 MiB` DB footprint).
- **Recommended Competition / Production Staging:** **`$70/mo`** (Vercel Pro `$20` + Render Standard 2 GB `$25` + Supabase Pro `$25`).
- **High-Throughput Production (`10x` Dataset Window / Multi-Investigator):** **`$130/mo`** (Vercel Pro `$20` + Render Pro 4 GB `$85` + Supabase Pro `$25`).
