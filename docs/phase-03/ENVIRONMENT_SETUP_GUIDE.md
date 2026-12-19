# FraudGraph AI — Environment Setup Guide

**Document ID:** `FG-P3-DOC-11`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  

---

## 1. Local Toolchain Prerequisites (Verified in Workspace)
- **Python:** `3.13.6` (standard CPython distribution)
- **Node.js / npm:** `v22.21.1` / `11.21.2`

---

## 2. Environment Variable Structure & Security Boundaries

Root `.env` is **preserved intact** and excluded via `.gitignore`. A sanitized template exists at `.env.example`.

| Variable Name | Visibility Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Frontend + Backend | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Frontend + Backend | Supabase public publishable key (`anon` scope only) |
| `NEXT_PUBLIC_APP_URL` | Frontend + Backend | Frontend origin (`http://localhost:3000` in dev) for CORS allowlist |
| `NEXT_PUBLIC_API_URL` | Frontend + Backend | FastAPI backend origin (`http://localhost:8000` in dev) |
| `SUPABASE_PROJECT_ID` | **Server-Only** | Supabase project identifier |
| `SUPABASE_SECRET_KEY` | **Server-Only** | Supabase service-role secret key (never exposed to browser) |
| `DATABASE_URL` | **Server-Only** | PostgreSQL connection URI (Supavisor/direct) |
| `GEMINI_API_KEY` | **Server-Only** | Gemini API key for server-side narrative assistant (never substitutes for ML XAI) |
| `APP_ENV` / `LOG_LEVEL` | Backend Runtime | Runtime environment (`development` / `production`) & logging level |

---

## 3. Reproducible Setup Commands

### Backend (`FastAPI`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Frontend (`Next.js`)
```powershell
cd frontend
npm ci
npm run typecheck
npm run lint
npm run build
npm run dev
```

*(Note: Production Supabase migrations and Auth wiring are intentionally deferred to **Phase 4**.)*
