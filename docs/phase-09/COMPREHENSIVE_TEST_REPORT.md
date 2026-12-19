# FraudGraph AI — Comprehensive Test Report

**Document ID:** `FG-P9-16`  
**Phase:** Phase 9/10

---

## 1. Automated Verification Summary (All Executed After Final Edits)

| Test Suite | Scope | Command | Result | Duration |
|---|---|---|---|---|
| **Unified Backend Pytest Suite (7 files)** | ML leakage, NetworkX graph, XAI math & PDF, Health/Security headers, Supabase RLS/Realtime, Replay APIs, Live E2E Investigation Lifecycle & Cross-User `404` | `$env:PYTHONPATH='backend'; .\backend\.venv\Scripts\pytest.exe backend/tests/... -v` | **`25 passed, 0 failed, 0 skipped`** | `237.06s` (`3m57s`) |
| **Phase 9 Scientific Holdout & Reproducibility Audit** | `5.078M` Parquet integrity, `150k` untouched early-Test eval (`5` models), 200-resample Bootstrap CIs, 2-seed determinism | `.\backend\.venv\Scripts\python.exe scripts\run_phase9_ml_audit.py` | **PASSED (`exit 0`)** | `<30s` |
| **Frontend Static Checks & Production Build** | `tsc --noEmit`, `eslint src`, `next build` (`17/17` routes) | `Set-Location frontend; npx tsc --noEmit; npx eslint src; npm run build` | **PASSED (`0` errors, `1` benign TanStack Table warning)** | `34s` |
| **Playwright Full E2E, Visual, Responsive & Graph Heap QA** | Auth login, all 7 pages, Obsidian & Arctic themes, 3x `3D <-> 2D <-> Table` heap check, `/alerts` XAI drawer, `/investigations` Case -> Note -> PDF, `1440`/`768`/`390` overflow check | `Set-Location frontend; npx playwright test tests/e2e/phase9_comprehensive_qa.spec.ts` | **`1 passed, 0 failed` (`0` console/page errors)** | `3m26s` |
| **Live API Latency Benchmark (11 endpoints)** | `12` measured + `2` warmup requests per endpoint with Supavisor pooler & analytics TTL cache | `.\backend\.venv\Scripts\python.exe scripts\run_phase9_api_benchmarks.py` | **PASSED (`11/11` HTTP `200`)** | `3m32s` |
| **Live 2D/3D FPS & Lighthouse Audit Suite** | Chromium SwiftShader `100/200/300` FPS + Desktop/Mobile Lighthouse across `/login`, `/`, `/ml-lab`, `/investigations` | `Set-Location frontend; node tests/e2e/phase9_perf_and_lighthouse.mjs` | **PASSED (`exit 0`)** | `3m26s` |
| **Security Dependency Audits** | Python `pip-audit --local` & Frontend `npm audit --json` | `pip-audit --local` / `npm audit --json` | **`0` Python advisories, `0` npm vulnerabilities** | `<10s` |

## 2. Explicit Scope Boundaries & Uncovered Surfaces

- **Playwright Cross-Browser Coverage:** Only Chromium (`chromium-1248`, `chromium-1259`) is installed in the local Playwright cache (`$env:LOCALAPPDATA\ms-playwright`); Firefox and WebKit rendering were **not executed**.
- **GPU Hardware:** 3D WebGL benchmarks ran under ANGLE SwiftShader software rendering, not physical GPU hardware.
