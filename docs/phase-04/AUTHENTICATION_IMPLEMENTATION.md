# FraudGraph AI — Authentication Implementation Report

**Document ID:** `FG-P4-DOC-04`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  

---

## 1. End-to-End Authentication Architecture

- **Authoritative Provider:** Supabase Auth (`https://wraplivqioyxmxguwxxu.supabase.co/auth/v1`) signing tokens with **`ES256` (EC P-256)** asymmetric keys published at `/.well-known/jwks.json`.
- **Frontend Session Handling (`@supabase/ssr`):**
  - Browser client (`frontend/src/lib/supabase/client.ts`) and Next.js Server client (`frontend/src/lib/supabase/server.ts`) manage HTTP-only session cookies without manually persisting passwords or tokens in `localStorage`.
  - Middleware (`frontend/src/middleware.ts`) validates sessions via `supabase.auth.getUser()` and redirects unauthenticated requests from `/settings` to `/login?next=/settings&reason=auth_required`.
- **Backend Cryptographic JWT Verification (`backend/app/security/auth.py`):**
  - Verifies `ES256`/`RS256` signature via `PyJWKClient` (`timeout=15`, cached JWKS), validates `exp`, `iss`, `aud="authenticated"`, `role="authenticated"`, rejects anonymous tokens, and includes `leeway=10` seconds for distributed clock skew (resolving an observed `ImmatureSignatureError` during live testing).
- **Profile Synchronization Trigger:** `public.handle_new_user()` (`SECURITY DEFINER SET search_path = ''`, execute revoked from `anon`/`authenticated`/`PUBLIC`) auto-provisions `user_profiles` and `user_preferences` on `auth.users` insert.

---

## 2. Implemented Authentication UI Screens (Obsidian & Arctic Themes)

- `/login` ([login/page.tsx](file:///c:/Users/Ananya/FraudGraph-AI/frontend/src/app/login/page.tsx)) — Email/password login, unconfirmed-email guidance, protected-route redirect notices, invalid credential alerts.
- `/register` ([register/page.tsx](file:///c:/Users/Ananya/FraudGraph-AI/frontend/src/app/register/page.tsx)) — Account registration with display name, password validation, and email-confirmation guidance screen.
- `/forgot-password` ([forgot-password/page.tsx](file:///c:/Users/Ananya/FraudGraph-AI/frontend/src/app/forgot-password/page.tsx)) — Recovery link dispatch via `resetPasswordForEmail`.
- `/reset-password` ([reset-password/page.tsx](file:///c:/Users/Ananya/FraudGraph-AI/frontend/src/app/reset-password/page.tsx)) — Password update completion via `updateUser`.
- `/auth/callback` ([auth/callback/route.ts](file:///c:/Users/Ananya/FraudGraph-AI/frontend/src/app/auth/callback/route.ts)) — Server-side PKCE code exchange.
- `/auth/unauthorized` ([auth/unauthorized/page.tsx](file:///c:/Users/Ananya/FraudGraph-AI/frontend/src/app/auth/unauthorized/page.tsx)) — Protected route access notice.
- `/settings` ([settings/page.tsx](file:///c:/Users/Ananya/FraudGraph-AI/frontend/src/app/settings/page.tsx)) — Protected profile & persistent PostgreSQL preferences workspace.

*(Note: Zero admin user-management modules or dummy social login buttons were added.)*
