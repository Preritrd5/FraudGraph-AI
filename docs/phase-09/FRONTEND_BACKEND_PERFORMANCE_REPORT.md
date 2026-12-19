# FraudGraph AI — Frontend & Backend Performance Report

**Document ID:** `FG-P9-14`  
**Phase:** Phase 9/10  
**Methodology Note:** Measured under synthetic Chrome DevTools throttling (`lighthouse`) and local FastAPI -> remote AWS Supavisor PostgreSQL pooler (`api_latency_benchmarks.json`, `12` requests after `2` warmup requests per endpoint). Notice `TBT` (Total Blocking Time) is lab synthetic; field `INP` (Interaction to Next Paint) is unmeasured in lab tests.

---

## 1. Backend API Latency Benchmarks (`11/11` HTTP `200 OK`)

| Method & Endpoint | Pre-Optimization P50 (ms) | Final Warm P50 (ms) | Final P95 (ms) | Notes / Driver |
|---|---|---|---|---|
| `GET /api/v1/analytics/summary` | `617.55` | **`2.52`** | `4.79` | **`~245x` speedup** via TTL cache + cached `default_ds` |
| `GET /api/v1/analytics/trends?bucket_hours=6` | `620.19` | **`2.73`** | `3.97` | **`~227x` speedup** via TTL cache |
| `GET /api/v1/analytics/risk-distribution` | *(route fix)* | **`2.50`** | `2.90` | Sub-3ms cached response (`invalidate_analytics_cache` on writes) |
| `GET /api/v1/graph/explore?max_nodes=300&max_edges=600` | `912.36` | **`314.48`** | `335.01` | **`2.9x` speedup**; NetworkX RAM cache + 1-RTT dataset cache |
| `GET /api/v1/health/ready` | `1030.91` | `1339.89` | `1675.66` | Live DB `SELECT 1` + table count RTT (~300ms/query to Supavisor) |
| `GET /api/v1/ml/experiments/compare` | `1698.22` | `1273.51` | `2577.97` | Joins persisted evaluation JSON blobs over remote pooler |
| `GET /api/v1/cases?page=1&page_size=20` | `1027.34` | `1330.76` | `1494.73` | Live PostgreSQL RLS-scoped query over remote pooler |
| `GET /api/v1/accounts?page=1&page_size=20` | `1680.79` | `1349.70` | `1912.64` | Paginated `77,839` account query over remote pooler |
| `GET /api/v1/alerts?page=1&page_size=20` | `1708.19` | `1364.48` | `1449.20` | Paginated `10,454` alert query + tx/account joins |
| `GET /api/v1/predictions/{id}/explain` | `1277.72` | `1586.88` | `1839.31` | Cached `prediction_explanations` read + causal 1-hop graph slice |
| `GET /api/v1/transactions?page=1&page_size=25` | `2241.28` | `2057.69` | `2604.42` | Exact `COUNT(*)` over `100,000` rows + multi-table join over remote pooler |

## 2. Network & Cold-Cache Optimizations Summary

- **`BUG-P9-02` (Graph Engine Cold Start):** Eliminated `LEFT JOIN LATERAL` correlated scan (`~75s`) -> single hash join + lock (`5.6s`, `~13.4x` faster), executed asynchronously at startup (`_bg_warmup()`).
- **Analytics In-Memory TTL Cache:** Eliminated redundant Supavisor round-trips on `/summary`, `/trends`, and `/risk-distribution` (`2.5–2.7ms` P50) while invalidating on `alerts.py`, `ml.py`, `inference.py`, and `replay_service.py` mutations.
- **Unresolved Latency Constraint:** Paginated PostgreSQL endpoints (`transactions`, `accounts`, `alerts`, `cases`) run `1.3s–2.1s` solely because our local workstation connects across WAN (~300ms RTT per SQL round-trip) to `aws-0-ap-southeast-2.pooler.supabase.com`. Deploying FastAPI co-located in the AWS Sydney (`ap-southeast-2`) region or switching exact `COUNT(*)` to keyset/cached estimates is documented for Phase 10 hosting.

## 3. Frontend Production Build & Lighthouse Performance

- **TypeScript + ESLint + Build:** `tsc --noEmit` (`0` err), `eslint src` (`0` err, `1` benign TanStack Table compiler warning), `next build` (`17/17` routes compiled).
- **Lighthouse Scores (`lighthouse_and_webgl_benchmarks.json`):**
  - `/login` Desktop: **Perf `85`** (`FCP 825ms, LCP 825ms, TBT 276ms, CLS 0.0001`), Mobile: **Perf `96`** (`FCP 804ms, LCP 804ms, TBT 215ms, CLS 0.0003`).
  - Authenticated Dashboard `/` (`Perf 15`, `FCP 820ms, LCP 8030ms, TBT 3829ms, CLS 0.4152`), `/ml-lab` (`Perf 23`, `TBT 2750ms, CLS 0.345`), `/investigations` (`Perf 29`, `TBT 859ms, CLS 0.2459`).
  - **Honest Root Cause:** `plotly.js-dist-min` (~3 MB client bundle hydration -> `2.7s–3.8s` headless lab TBT) and dynamic-height client data panels shifting upon initial query hydration (`CLS 0.25–0.42`). Recommended for post-Phase 9 optimization (bundle splitting / lightweight SVG sparklines or fixed-height card containers).
