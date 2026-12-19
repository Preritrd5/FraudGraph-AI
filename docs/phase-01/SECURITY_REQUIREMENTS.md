# FraudGraph AI — Security and Data Privacy Requirements

**Document ID:** `FG-DOC-08`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  

---

## 1. Environment & Credential Baseline (Phase 1 Inspection)

Workspace inspection of `.env` verified that all 8 required configuration variables are present and populated (`SET`; values strictly unexposed):
- `NEXT_PUBLIC_SUPABASE_URL` (client/server public endpoint)
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (client/server publishable key)
- `SUPABASE_PROJECT_ID` (project identifier)
- `SUPABASE_SECRET_KEY` (**strictly server-side**)
- `DATABASE_URL` (**strictly server-side**)
- `GEMINI_API_KEY` (**strictly server-side** — for AI-assisted investigative features only; never substitutes for Scikit-learn fraud detection or ML XAI)
- `NEXT_PUBLIC_APP_URL` (frontend URL)
- `NEXT_PUBLIC_API_URL` (backend API URL)

**Non-Negotiable Credential & Integration Rules:**
1. Existing `.env` variable names and values must be preserved without modification or overwriting.
2. `SUPABASE_SECRET_KEY`, `DATABASE_URL`, and `GEMINI_API_KEY` must **never** be exposed to browser bundles, `NEXT_PUBLIC_*` variables, client logs, console output, API responses, documentation, or GitHub.
3. `.env` (and any environment variant files) must be excluded via `.gitignore` prior to Git initialization/commits in Phase 3.
4. No dummy credentials, mock databases, or `localStorage`-based alternatives to Supabase may be introduced.
5. Database, Supabase, and Gemini API connectivity must be verified in Phase 4+ prior to implementing dependent features; any missing/invalid credential will be reported specifically without revealing its value.

---

## 2. Security & Privacy Requirements Matrix (`SEC-01` to `SEC-17`)

| Req ID | Security Domain | Requirement Specification | Implementation Phase |
|---|---|---|---|
| **SEC-01** | Secure authentication | Authenticate all application users via Supabase Auth with strong password policy and secure cookie/token handling (`@supabase/ssr`). | Phase 4 |
| **SEC-02** | Server-side authorization | FastAPI must validate Supabase JWT signatures/claims (`sub`, `role`, `exp`) on every protected endpoint; never trust client-supplied user IDs. | Phase 4 |
| **SEC-03** | Row Level Security (RLS) | Enable PostgreSQL RLS on **100% of application tables** (`user_preferences`, `datasets`, `transactions`, `accounts`, `predictions`, `alerts`, `investigation_cases`, `case_notes`, `case_evidence`, `ml_experiments`, `ml_models`, `investigation_reports`). | Phase 4 |
| **SEC-04** | Protected database access | Restrict anonymous (`anon`) PostgreSQL privileges; enforce explicit `authenticated` and `service_role` policies; route ML ingestion writes through server-side FastAPI with least privilege. | Phase 4 |
| **SEC-05** | Secure API endpoints | Enforce strict CORS allowlists matching `NEXT_PUBLIC_APP_URL`, HTTPS/TLS in deployment, security headers (CSP, `X-Content-Type-Options`, `X-Frame-Options`), and authenticated access on all non-health endpoints. | Phase 4 & 10 |
| **SEC-06** | Request validation | Validate all FastAPI request payloads, path params, and query filters (`max_hops <= 3`, `limit <= 200`, valid sort columns) using strict Pydantic v2 schemas. | Phase 4 |
| **SEC-07** | Input sanitization | Parameterize all SQL queries (no raw string interpolation); sanitize/escape markdown/notes rendered in UI to prevent Stored XSS; guard CSV formula/injection characters on exported reports. | Phase 4 & 8 |
| **SEC-08** | Dataset upload validation | Validate uploaded files by MIME type, file extension (`.csv`, `.parquet`), strict size cap matching tier limit, header schema verification, row sanity bounds, and safe streaming parsing without `eval`/`pickle` on untrusted user inputs. | Phase 4 & 5 |
| **SEC-09** | Safe model deserialization | Load `.joblib` artifacts **only** from trusted server-controlled Supabase Storage paths verified against `ml_models` registry checksums (SHA-256)—never deserialize user-uploaded pickle/joblib files directly. | Phase 5 |
| **SEC-10** | Secure file access | Store evidence attachments, datasets, and investigation reports in **private** Supabase Storage buckets served exclusively via short-lived signed URLs after RLS authorization checks. | Phase 4 & 8 |
| **SEC-11** | Rate limiting | Apply API rate limiting on authentication-sensitive actions, dataset uploads, ML training triggers, live transaction scoring, and on-demand SHAP requests to prevent DoS/CPU exhaustion. | Phase 4 & 9 |
| **SEC-12** | Error handling & information hygiene | Return structured error envelopes (`code`, `message`, `request_id`) to clients; never expose Python tracebacks, SQL statements, filesystem paths, or env values in HTTP responses. | Phase 4 |
| **SEC-13** | Environment variable management | Keep server-only secrets (`SUPABASE_SECRET_KEY`, `DATABASE_URL`) strictly in FastAPI / Next.js server runtime; provide `.env.example` with placeholder keys only in Phase 3. | Phase 3 & 4 |
| **SEC-14** | Dependency vulnerability management | Run `npm audit` and `pip-audit` / dependency checks during Phase 9 QA; pin dependency versions cleanly and remediate critical/high CVEs before competition deployment. | Phase 9 |
| **SEC-15** | Audit trails | Record immutable audit entries for case creation, case status transitions, evidence additions, alert dispositions, and active model promotions (`actor_id`, `timestamp`, `action`, `diff`). | Phase 4 & 8 |
| **SEC-16** | User data isolation | Scope user preferences, personal investigation drafts/cases (or authorized team workspace roles as designed in Phase 2/4), and private evidence uploads strictly via RLS `auth.uid()` policies. | Phase 4 |
| **SEC-17** | Synthetic & public data privacy policy | Enforce strict prohibition on uploading or committing real private banking/customer PII; only public synthetic datasets (e.g., IBM AML-Data) or authorized synthetic test schemas are permitted. | All Phases |
