# FraudGraph AI — Environment, Configuration & Secrets Hygiene Governance

**Document ID:** `FG-P10-04`

---

## 1. Environment Variable Classification (Values Strictly Redacted)

| Variable Name | Scope & Permitted Location | Usage in FraudGraph AI |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public Browser + Server (`frontend`, `backend`) | Supabase project Auth & REST base endpoint |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public Browser + Server (`frontend`, `backend`) | Client-safe anon/publishable key bounded strictly by RLS |
| `NEXT_PUBLIC_APP_URL` | Public Browser + Backend CORS allowlist | Canonical frontend URL (`http://localhost:3000` in dev) |
| `NEXT_PUBLIC_API_URL` | Public Browser (`frontend`) | FastAPI REST endpoint URL |
| `SUPABASE_PROJECT_ID` | Server Only (`backend`) | Required for automatic Supavisor IPv4 pooler fallback (`postgres.<id>`) |
| `SUPABASE_SECRET_KEY` | **Strictly Server-Side Secret** (`backend`) | Admin storage signing, model artifact sync, automated test fixtures |
| `DATABASE_URL` | **Strictly Server-Side Secret** (`backend`) | Authenticated asyncpg PostgreSQL connection string |
| `GEMINI_API_KEY` | **Strictly Server-Side Secret** (`backend`) | Optional server-side case narrative summarization (`FR-D11` never replaces XAI) |

## 2. Verification Checks

- Root `.gitignore` excludes `.env`, `.env.*`, backend `.venv`, and large raw data files cleanly.
- `[.env](file:///C:/Users/Ananya/FraudGraph-AI/.env)` remained preserved without credential exposure across Playwright, Pytest, or build logs; frontend `.next` production chunks contain zero `SUPABASE_SECRET_KEY`, `DATABASE_URL`, or `GEMINI_API_KEY` secrets (re-verified in `SECURITY_AUDIT_FINAL.md`).
