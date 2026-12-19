# FraudGraph AI — Repository Architecture

**Document ID:** `FG-P2-DOC-17`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Status:** Blueprint Only *(Repository initialization deferred to Phase 3)*  

---

## 1. Finalized Modular Repository Structure

```text
FraudGraph-AI/
├── .env                              # Existing credentials (NEVER committed; protected by .gitignore)
├── .env.example                      # Sanitized placeholder template (created in Phase 3)
├── .gitignore                        # Excludes .env*, node_modules, .venv, data/raw, *.joblib, scratch
├── README.md                         # Project overview & setup guide
├── docs/
│   ├── phase-01/                     # Phase 1 planning deliverables (12 docs)
│   ├── phase-02/                     # Phase 2 architecture & dataset deliverables (18 docs)
│   └── phase-03..10/                 # Subsequent phase deliverables
├── supabase/
│   ├── config.toml                   # Supabase CLI/project config (Phase 4)
│   ├── migrations/                   # Versioned SQL migrations & RLS policies (Phase 4)
│   └── seed/                         # Deterministic competition/demo seed helpers (no PII)
├── frontend/                         # Next.js App Router (TypeScript + Tailwind CSS)
│   ├── package.json
│   ├── next.config.ts
│   ├── tsconfig.json
│   ├── src/
│   │   ├── app/                      # Route groups: (auth), (command-center), error/not-found
│   │   ├── components/
│   │   │   ├── ui/                   # Radix-wrapped accessible primitives
│   │   │   ├── layout/               # Command Center sidebar, top telemetry bar, theme switcher
│   │   │   ├── charts/               # Lazy Plotly wrappers (ssr: false)
│   │   │   ├── graph/                # ForceGraph3D, Cytoscape2D, shared controls, WebGL fallback
│   │   │   ├── xai/                  # Score semantics, deviations, sensitivity, SHAP & AI narrative panels
│   │   │   └── workspace/            # Case notes, evidence, audit timeline, report export
│   │   ├── lib/
│   │   │   ├── supabase/             # browser.ts, server.ts, middleware.ts (publishable key only)
│   │   │   ├── api/                  # Typed FastAPI fetch client & TanStack Query hooks
│   │   │   └── webgl/                # Capability detection & theme token helpers
│   │   └── types/                    # TypeScript DTOs mirroring FastAPI Pydantic schemas
│   └── tests/
│       └── e2e/                      # Playwright E2E, responsive, theme & Lighthouse scripts
├── backend/                          # Python 3.13 FastAPI Modular Monolith
│   ├── pyproject.toml / requirements.txt
│   ├── app/
│   │   ├── main.py                   # FastAPI app, lifespan model/graph loader, CORS, rate limiter
│   │   ├── core/                     # config.py (env validation), security.py (JWT/RLS), errors.py
│   │   ├── db/                       # Asyncpg/Supabase pool & typed repositories
│   │   ├── api/v1/                   # Modular routers: health, auth, datasets, transactions,
│   │   │                             # replay, accounts, graph, ml, alerts, xai, cases, dashboard
│   │   ├── schemas/                  # Pydantic v2 request/response DTOs
│   │   ├── ml/                       # preprocessing.py, features.py, trainer.py, evaluator.py,
│   │   │                             # scorer.py, xai_engine.py, registry.py
│   │   ├── graph/                    # builder.py, analytics.py, communities.py, snapshots.py, paths.py
│   │   ├── services/                 # replay_service.py, report_service.py, gemini_assistant.py
│   │   └── workers/                  # Async background ML & ingestion task manager
│   └── tests/                        # Pytest suite: unit, leakage, API, RLS, latency benchmarks
└── data/                             # Gitignored local ML working directory (Phase 5)
    ├── raw/                          # Downloaded HI-Small CSV / Patterns (gitignored)
    ├── processed/                    # Versioned sorted Parquet intermediates (gitignored)
    └── artifacts/                    # Local verified .joblib cache synced with Supabase Storage
```

---

## 2. Dependency Boundaries & Naming Conventions

1. **Frontend $\leftrightarrow$ Backend Boundary:** Strict HTTP/JSON REST under `/api/v1/*` with Pydantic schemas on backend mirrored in `frontend/src/types/`. Frontend never imports Python code or accesses `SUPABASE_SECRET_KEY`/`DATABASE_URL`/`GEMINI_API_KEY`.
2. **ML $\leftrightarrow$ API Boundary:** `backend/app/ml/` and `backend/app/graph/` contain pure, unit-testable domain logic decoupled from FastAPI HTTP objects so Pytest can test causal feature pipelines and leakage invariants directly without HTTP overhead.
3. **Naming Conventions:**
   - Python: `snake_case` files/functions/variables, `PascalCase` Pydantic models/classes.
   - TypeScript/React: `PascalCase.tsx` components, `camelCase.ts` hooks/utils (`use*.ts`), kebab-case Next.js route segments (`/ml-lab`).
   - SQL: `snake_case` tables/columns, explicit `idx_<table>_<cols>` indexes, numbered migrations `YYYYMMDDHHMMSS_<description>.sql`.
