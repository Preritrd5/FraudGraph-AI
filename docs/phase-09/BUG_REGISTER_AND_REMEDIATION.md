# FraudGraph AI — Bug Register & Remediation Log

**Document ID:** `FG-P9-17`  
**Phase:** Phase 9/10

---

## 1. Defects Identified & Fixed During Phase 9 QA

| Bug ID | Severity | Location | Root Cause | Resolution Applied | Verification Status |
|---|---|---|---|---|---|
| **`BUG-P9-00`** | **P1 (Security)** | `backend/requirements.txt` (`starlette==0.46.2`) | `fastapi==0.115.14` constrained Starlette `<0.47.0`, leaving `14` `PYSEC-2026-*` CVEs reported by `pip-audit` | Upgraded `fastapi==0.168.1` & `starlette==1.10.0`; pinned `requirements.txt` | **CLOSED** (`pip-audit --local`: `0` issues) |
| **`BUG-P9-01`** | **P1 (Causal Leak/Bug)** | `backend/app/services/explanation_service.py` | Called nonexistent `graph_engine.build_subgraph_dto(...)` with uncausal window | Switched to `graph_engine.query_subgraph(..., end_ts=cutoff_ts.isoformat())` & `dto["meta"].get("truncated_by_budget")` | **CLOSED** (`test_phase9_live_e2e_security.py` + `test_replay_and_apis.py`) |
| **`BUG-P9-02`** | **P2 (Perf)** | `backend/app/graph/engine.py` | Correlated `LEFT JOIN LATERAL` over 100k predictions took `~75s` on cold build | Single `active_model_id` hash join + `asyncio.Lock` `_build_cache_uncached` (`5.6s`, `~13.4x` speedup) + startup `_bg_warmup()` | **CLOSED** (`explore` P50 `314.48ms`) |
| **`BUG-P9-03`** | **P3 (Drift)** | `health.py`, `test_health.py`, `test_supabase_integration.py` | Legacy Phase 4 metadata reported `"Phase 4"` / `19` tables / `ml_model_loaded: false` | Updated to `"0.9.0-phase9"`, `tables_present >= 25`, genuine ML/graph flags | **CLOSED** (`25/25` pytest pass) |
| **`BUG-P9-04`** | **P1 (Runtime 500)** | `backend/app/services/explanation_service.py` | `json.dumps(graph_ev)` crashed with `TypeError: UUID is not JSON serializable`; schema drift on `statistical_deviations` aliases | Added `default=str` serialization, explicit `str()` conversion, preserved backward-compat field aliases | **CLOSED** (`explain` `200 OK` live + Playwright drawer) |
| **`BUG-P9-05`** | **P1 (Lifecycle)** | `replay_service.py`, `postgres.py`, `main.py` | Active background replay tasks prevented `asyncpg.pool.close()` during shutdown | Added `replay_manager.shutdown()` + `asyncio.wait_for(..., 4.0)` `.terminate()` fallback | **CLOSED** (`uvicorn` + pytest clean teardown) |
| **`BUG-P9-06`** | **P1 (SQL 500)** | `backend/app/api/v1/cases.py` | `_load_case_dossier` queried nonexistent `ac.flagged_tx_count, ac.total_amount_usd` | Computed flagged tx via alerts subquery and USD volume via `(ac.total_in_usd + ac.total_out_usd)::float8` | **CLOSED** (`test_phase9_live_e2e_security.py` + Playwright) |
| **`BUG-P9-07`** | **P1 (SQL 500)** | `backend/app/api/v1/cases.py` | `generate_investigation_report` queried nonexistent `datasets.version_tag` | Updated SQL to `SELECT name, source_type FROM public.datasets` | **CLOSED** (ReportLab PDF generated & parsed live) |
| **`BUG-P9-08`** | **P2 (Visual UI)** | `frontend/src/app/page.tsx` | Dashboard temporal Plotly chart had `margin.r=18`, overlapping right y-axis ticks and axis title | Expanded `margin: { l: 54, r: 66, t: 24, b: 48 }` + `automargin: true` | **CLOSED** (Verified in `dashboard-obsidian.png`) |
| **`BUG-P9-09`** | **P2 (UI Text)** | `page.tsx`, `accounts/page.tsx`, `alerts/page.tsx`, `transactions/page.tsx`, `GraphWorkspace.tsx` | Literal backslash `\$` rendered before dollar figures (`\$29,962.08 USD`) | Removed erroneous backslashes cleanly across all 5 files | **CLOSED** (Verified across re-captured PNGs) |
| **`BUG-P9-10`** | **P2 (Visual UI)** | `frontend/src/app/ml-lab/page.tsx` | ML Lab AP comparison rotated ticks collided with bottom legend | Moved legend to top horizontal (`y: 1.14`), shortened tick names, `b: 86` | **CLOSED** (Verified in `ml-lab-obsidian.png`) |
| **`BUG-P9-11`** | **P3 (UI Polish)** | `frontend/src/app/transactions/page.tsx` | `SearchInput` width `w-48` clipped `Filter bank:account...` placeholder | Widened to `w-56` | **CLOSED** (`next build` + visually checked) |

## 2. Remaining Known Limitations (Not Hidden)

- **Authenticated Page Lighthouse Performance (`15–29` Desktop):** Driven by synchronous/hydration loading of the ~3 MB `plotly.js-dist-min` bundle (`TBT 2.7–3.8s`) and dynamic data panel height changes (`CLS 0.25–0.42`). Documented transparently in `FRONTEND_BACKEND_PERFORMANCE_REPORT.md` as a post-Phase 9 bundle-optimization candidate.
- **Cross-Browser Playwright Matrix:** Executed on Chromium; Firefox & WebKit caches are absent locally (`TEST_REPORT`).

## 3. Additional Master Refinement & Phase 10 Fixes

| Bug ID | Severity | Location | Root Cause | Resolution Applied | Verification Status |
|---|---|---|---|---|---|
| **`BUG-P10-01`** | **P2 (CORS / 500)** | `backend/app/main.py`, `db/postgres.py`, `api/v1/profile.py` | `attach_request_id` `@app.middleware` wrapped outside `CORSMiddleware`, stripping CORS headers on idle `asyncpg` TLS socket resets (`ConnectionResetError`); missing `user_profiles` insert on first `preferences` probe caused FK violation | Moved `CORSMiddleware` to outermost wrapper, set `max_inactive_connection_lifetime=45.0` & single-flight cache lock (`1800s`), auto-ensured `user_profiles` row in `get_preferences` | **CLOSED** (`phase10_regression_and_alignment.spec.ts` `0` errors) |
| **`BUG-P10-02`** | **P2 (HTML / Layout)** | `Button.tsx`, `transactions/page.tsx`, `investigations/page.tsx`, `ml-lab/page.tsx`, `CommandCenterShell.tsx` | Nested `<Link><Button>` emitted overlapping interactive bounding boxes (`768px`); `/investigations` duplicated PDF report buttons; `/transactions` duplicated pagination bars | Exported SSR/Client `buttonVariants()`, added `hidePagination`, removed duplicate header PDF controls, unified `h-10` controls & `6px` scrollbars | **CLOSED** (`28/28` viewport-route checks `0` overlap & `0` overflow) |
| **`BUG-P10-03`** | **P3 (404 / RSC)** | `frontend/src/app/icon.svg`, `CommandCenterShell.tsx`, `middleware.ts` | Missing favicon & sidebar prefetch RSC probes during sign-out caused 404 console logs | Added `icon.svg`, set `prefetch={false}` on sidebar links, clean full sign-out navigation & `_rsc` bypass | **CLOSED** (`0` console `404`s) |
