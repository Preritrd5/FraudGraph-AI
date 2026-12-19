# FraudGraph AI — Dependency Version & Security Audit Report

**Document ID:** `FG-P3-DOC-12`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  
**Verification Date:** December 2026  

---

## 1. Frontend Dependencies (`frontend/package.json` + `package-lock.json`)

- **Runtime:** Node.js `v22.21.1` / npm `11.21.2`
- **Install Audit (`npm install`):** `745` packages installed, **`0` vulnerabilities** reported by npm audit.
- **Exact Pinned / Verified Ranges:**

| Package | `package.json` Range | Notes & Verification |
|---|---|---|
| `next` | `^16.5.1` | Builds cleanly with Turbopack (`next build` 0 errors) |
| `react` / `react-dom` | `^19.3.1` | Verified compatible with Radix UI, Motion, TanStack, and `react-plotly.js` |
| `typescript` | `^5.9.3` | Selected `<6.1.0` to satisfy `eslint-config-next@16.5.1` peer constraint cleanly |
| `tailwindcss` / `@tailwindcss/postcss` | `^4.3.5` | CSS-first `@theme` + custom semantic variables |
| `cytoscape` | `^3.35.1` | Ships own TypeScript types (`@types/cytoscape` note: optional stub) |
| `react-force-graph-3d` | `^1.29.3` | Bundles `3d-force-graph` + aligned `three` without standalone version conflicts |
| `plotly.js` / `react-plotly.js` | `^4.3.1` / `^4.1.0` | Peer-compatible with React 19; lazy-loaded client-side (`ssr: false`) |
| `motion` | `^15.0.2` | Wrapped with `<MotionConfig reducedMotion="user">` |
| `@radix-ui/react-*` | `1.1.13`–`2.2.6` | Accessible dialog, drawer, select, dropdown, tabs, switch, checkbox, radio, tooltip |
| `@tanstack/react-query` | `^5.108.7` | Server/API state caching |
| `@tanstack/react-table` | `^8.21.3` | Selected stable v8 LTS for predictable sorting/pagination APIs |
| `@supabase/supabase-js` / `@supabase/ssr` | `^2.120.0` / `^0.12.7` | Prepared for Phase 4 SSR auth & Realtime |
| `lucide-react` | `^1.91.0` | Crisp SVG iconography |
| `@playwright/test` / `lighthouse` | `^1.66.0` / `^13.8.0` | E2E, responsive, WebGL, and performance/accessibility auditing |

---

## 2. Backend Dependencies (`backend/requirements.txt`)

- **Runtime:** Standard CPython `3.13.6` inside `backend/.venv` (`108` frozen packages in `backend/requirements.txt`).
- **Key Verified Versions:**
  - `fastapi==0.115.14`, `starlette==0.46.2`, `uvicorn==0.56.0`, `pydantic==2.14.4`, `pydantic-settings==2.16.4`
  - `scikit-learn==1.10.0`, `pandas==3.1.2`, `numpy==2.5.5`, `scipy==1.18.1`, `networkx==3.7`, `joblib==1.6.0`, `shap==0.54.1`
  - `supabase==2.34.1`, `asyncpg==0.32.0`, `google-genai==3.9.0`, `pytest==9.2.0`, `httpx==0.28.1`, `pip-audit==2.10.1`

### 2.1 Security Audit Finding (`pip-audit`) — Reported Without Destructive Auto-Upgrade
Running `pip-audit` against `backend/.venv` reported **14 known advisories in 1 transitive package**:
- **Package:** `starlette==0.46.2` (pinned by `fastapi==0.115.14` `<0.47.0` upper bound)
- **Advisory IDs:** `PYSEC-2026-1941`, `PYSEC-2026-1942`, `PYSEC-2026-161`, `PYSEC-2026-2281`, `PYSEC-2026-2280`, `PYSEC-2026-249`, `PYSEC-2026-248` (remediated in `starlette >= 0.47.2` / `>= 1.0.1`–`1.3.1`).
- **Evaluation & Policy:** Per Phase 3 security rules, no blind destructive dependency upgrade was applied automatically. `fastapi>=0.115.0,<0.116.0` was the Phase 2 baseline pin; upgrading FastAPI to a newer patch/minor release (`fastapi>=0.116+` / Starlette `>=0.47.2+`) will be evaluated and explicitly approved prior to Phase 4/10 production deployment.
