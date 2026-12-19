# FraudGraph AI — Technology Compatibility Matrix

**Document ID:** `FG-P2-DOC-15`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Verification Date:** December 2026 *(checked against local runtimes Python `3.13.6`, Node `v22.21.1`, npm `11.21.2` and official package registries)*  

---

## 1. Frontend & QA Compatibility Matrix

| Technology | Purpose | Proposed Stable Version | Runtime Requirements | Dependency Constraints & Known Concerns | Security & Licensing | Final Recommendation |
|---|---|---|---|---|---|---|
| **Next.js** | Full-stack React App Router web framework | `15.x` or `16.x` *(pin exact tested minor in Phase 3)* | Node.js `>=20.9` (local `22.21.1` verified) | Server Components break on browser-only Viz libs (`window`); isolate WebGL/Plotly via `'use client'` + `dynamic(..., { ssr: false })` | MIT; configure CSP/headers & avoid leaking server env | **Adopt** (`15.x` LTS-proven or `16.x` verified with React 19) |
| **React** | UI rendering runtime | `19.x` | Bundled with Next.js 15/16 | Older chart wrappers (`react-plotly.js`) may declare React 18 peer boundaries triggering npm `ERESOLVE` | MIT | **Adopt** (use `package.json` `overrides` or `--legacy-peer-deps` only where verified) |
| **TypeScript** | Static type safety | `5.7.x`–`5.9.x` | Node.js `>=20` | Enforce `strict: true` and `moduleResolution: "bundler"` | Apache-2.0 | **Adopt** |
| **Tailwind CSS** | Utility-first styling (`@tailwindcss/postcss`) | `4.x` (`@theme` CSS-first) | Node `20+`, Chrome `111+`/Safari `16.4+` | Drops legacy `tailwind.config.js` pattern; align Radix/UI plugins cleanly in Phase 3 | MIT | **Adopt** |
| **Cytoscape.js** | 2D forensic network visualization | `3.35.0` (+ `@types/cytoscape`) | Modern browser Canvas/DOM | Must mount in `'use client'` with explicit container height and `cy.destroy()` cleanup on unmount | MIT | **Adopt** |
| **React Force Graph 3D** | Interactive 3D WebGL financial graph | `1.29.3` | WebGL2 browser | Bundles `three` internally; statically importing crashes Next.js SSR | MIT | **Adopt** (`ssr: false` dynamic wrapper) |
| **Three.js** | 3D scene/camera/WebGL engine | Aligned to `react-force-graph-3d` peer/bundled `three` (e.g., `0.17x`–`0.187.0`) | WebGL2 | **Critical:** Never install a mismatched standalone `three` major/minor alongside `react-force-graph-3d` (`instanceof THREE.Object3D` failures) | MIT | **Adopt via aligned resolution** |
| **Plotly (`plotly.js` + `react-plotly.js`)** | PR curves, distributions, time-series trends | `plotly.js` `4.3.1` (or `plotly.js-basic-dist-min` + `react-plotly.js`) | Browser DOM | Large bundle (>3 MB full); lazy-load + prefer partial bundle for fast LCP; React 19 peer override may be needed on `react-plotly.js` | MIT | **Adopt with lazy/partial bundle** |
| **Motion** | Purposeful transitions & micro-interactions | `15.0.2` (`motion/react`) | React 19 | Gate animations behind reduced-motion preference (`UX-14`) | MIT | **Adopt** |
| **Radix UI** | Accessible UI primitives (Dialog, Tabs, Select, Tooltip) | Latest React-19-compatible `@radix-ui/react-*` | React 19 | Ensure up-to-date primitives supporting React 19 `ref`-as-prop cleanly | MIT | **Adopt** |
| **TanStack Query** | Server/API caching & pagination state | `5.108.7` | React 18/19 | Pair cleanly with Supabase Bearer token interceptor | MIT | **Adopt** |
| **TanStack Table** | Virtualized/paginated sorting & filtering tables | `8.x` stable or `9.3.1` *(pin cleanly in Phase 3)* | React 18/19 | Note v9 is newer; verify `@tanstack/react-table` v8 vs v9 TypeScript stability in Phase 3 lockfile | MIT | **Adopt** |
| **Lucide React** | Enterprise SVG iconography | `1.91.0` | React 18/19 | Tree-shakeable ES imports | ISC | **Adopt** |
| **Supabase JS SDKs** | Auth, Storage, Realtime (`@supabase/supabase-js`, `@supabase/ssr`) | `2.120.0` & `0.12.7` | Browser + Next.js SSR | Use `@supabase/ssr` for cookie-backed Next.js middleware + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` only | MIT | **Adopt** |
| **Playwright** | End-to-end functional, responsive & WebGL testing | `@playwright/test` `1.65.x`–`1.66.0` | Node `20+` | Headless Chromium requires GPU/SwiftShader flags when profiling WebGL 3D routes | Apache-2.0 | **Adopt** |
| **Lighthouse** | Performance & WCAG/Accessibility audits | `13.8.0` | Node `20+`, Chrome | Audit production build (`next build && next start`), not `next dev` | Apache-2.0 | **Adopt** |

---

## 2. Backend, ML & Graph Compatibility Matrix

| Technology | Purpose | Proposed Stable Version | Runtime Requirements | Dependency Constraints & Known Concerns | Security & Licensing | Final Recommendation |
|---|---|---|---|---|---|---|
| **Python** | Backend & ML runtime | `3.13.6` *(verified locally)* | Standard **CPython 3.13** | Avoid experimental free-threaded `3.13t` due to C-extension wheel requirements in SciPy/scikit-learn/SHAP | PSF | **Adopt** |
| **FastAPI** | Modular monolith REST API | `0.115.x` (`>=0.115.0,<0.116.0`) | Python `>=3.8`, Pydantic v2, Uvicorn | Pin minor range (`0.115.*`) to avoid upstream 0.x breaking changes | MIT | **Adopt** |
| **Scikit-learn** | `OneClassSVM` (core) + `IsolationForest`, `LocalOutlierFactor` | `1.6.x` or `1.7.x` | Standard CPython 3.13, matching NumPy/SciPy | Must match exact minor version between training and serving `.joblib` artifacts | BSD-3-Clause | **Adopt** |
| **Pandas** | Tabular ETL, Parquet IO, feature engineering | `2.2.x`–`3.1.2` *(align with scikit-learn/shap upper bounds in Phase 3!)* | Python `3.13`, PyArrow | **Caution:** Pandas 3.x may have stricter upper bounds with `shap` or `scikit-learn`; resolve exact mutually compatible pin via `pip` in Phase 3 | BSD-3-Clause | **Adopt (pin compatible minor)** |
| **NumPy** | Vectorized numerical computing | `2.1.x`–`2.5.x` *(aligned with `scikit-learn` & `shap`)* | Python `3.13` | Must satisfy `shap` and `scikit-learn` C-ABI constraints | BSD-3-Clause | **Adopt (pin compatible minor)** |
| **NetworkX** | Directed graph analytics, centrality, Louvain | `3.4.x`–`3.7` | Python `3.13` | Pure-Python memory overhead on millions of edges; use bounded operational/snapshot graphs only | BSD-3-Clause | **Adopt** |
| **Joblib** | Model pipeline serialization | `1.4.x`–`1.6.0` | Python `3.13` | Pickle-backed; **never load untrusted uploaded files** (`SEC-09`, SHA-256 verify server paths) | BSD-3-Clause | **Adopt** |
| **SHAP** | Constrained `KernelExplainer` XAI (`FR-D07`, `FR-D08`) | `0.46.x`–`0.54.1` *(verify Python 3.13 + NumPy wheel compatibility in Phase 3)* | Python `3.11–3.13`, NumPy, SciPy | **Slow on `OneClassSVM`**: enforce `shap.kmeans` ($K \le 30$) + capped `nsamples` + DB caching | MIT | **Adopt (constrained)** |
| **Supabase Python SDK** | Backend Storage/Auth/DB helpers (`supabase` + `asyncpg`/`psycopg`) | Latest stable v2 (`>=2.x`) | Python `3.13`, `httpx` | Use Supavisor pooler URL (`DATABASE_URL`) for high-throughput async SQL ingestion | MIT | **Adopt** |
| **Pytest** | Backend, ML leakage, RLS & API unit/integration tests | `8.x`–`9.2.0` | Python `3.13` | Pair with `pytest-asyncio` & FastAPI `TestClient` | MIT | **Adopt** |
| **Google Gemini SDK (`google-genai`)** | Server-side AI investigative narrative assistant | Latest stable `google-genai` | Python `3.13`, `GEMINI_API_KEY` | Strictly server-side; **never replaces Scikit-learn or genuine XAI** (`FR-D11`) | Apache-2.0 | **Adopt (server-side only)** |
