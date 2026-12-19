# FraudGraph AI — Verified Local vs. Proposed Production Architecture

**Document ID:** `FG-P10-03`

---

## 1. Architecture Diagram (`competition/diagrams/01_overall_system_architecture.png` & `04_future_production_deployment.png`)

### Verified Current Architecture (Local Development + Cloud Supabase Data Plane)
- **Client Browser / Playwright:** Next.js `16.5.1` (`127.0.0.1:3000`, React 19, Midnight Navy & Cream design system, Plotly, Cytoscape 2D, Three.js 3D WebGL).
- **Local FastAPI Application (`127.0.0.1:8000`):** Uvicorn Python `3.13.6`, ES256 JWKS verification, Per-user/IP rate limiter, 74 REST routes, `OneClassSVM` (`EXP-C`) + `IsolationForest` + `LOF` registry (SHA-256 verified), async `NetworkX` (`asyncio.to_thread`), 3-layer XAI + conditional `KernelSHAP`, `ReportLab` PDF builder, `ReplayEngineManager`, single-flight analytics TTL cache.
- **Managed Cloud Data Plane (`Supabase ap-southeast-2`):** PostgreSQL `17.12` (`25` RLS tables, Supavisor IPv4 pooler fallback, `266.16 MiB` footprint), Supabase Auth, `4` Private Storage Buckets, `10` selective Realtime WAL tables.

### Proposed Future Production Architecture (Postponed)
- **Vercel Edge CDN / Next.js SSR (`$20/mo Pro`)** -> HTTPS Bearer JWT -> **Render Standard/Pro FastAPI Container (`ap-southeast-2`, `$25–$85/mo`, `>=2–4 GB RAM`)** -> Private/TLS Pooler `<10 ms` RTT -> **Supabase Pro (`ap-southeast-2`, `$25/mo`, `8 GB` DB)**.

## 2. Explicit Security Boundaries

- **Trust Boundary 1 (Browser <-> Auth/Frontend):** Holds only public `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, plus user session cookie/JWT. Never holds `SUPABASE_SECRET_KEY`, `DATABASE_URL`, or `GEMINI_API_KEY`.
- **Trust Boundary 2 (FastAPI Backend):** Enforces `ES256` cryptographic JWT signature verification (`leeway=10`), CORS exact origin matching, `X-Content-Type-Options: nosniff`, `owner_id` authorization on investigation endpoints, and SHA-256 verification before `joblib.load()`.
- **Trust Boundary 3 (Supabase Data & Storage):** Enforces PostgreSQL RLS across all `25` tables and blocks anonymous public Storage bucket downloads.
