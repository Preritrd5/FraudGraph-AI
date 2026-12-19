# FraudGraph AI — Phase 6 Supabase Frontend Integration Report

**Phase:** 6/10 — Premium Frontend & Page-by-Page Development  
**Files:** `frontend/src/middleware.ts` (`63L`), `frontend/src/lib/supabase/client.ts`, `frontend/src/lib/supabase/server.ts`, `frontend/src/hooks/usePlatformRealtime.ts` (`90L`), `frontend/src/hooks/useRealtimeStatus.ts` (`71L`), `frontend/src/components/providers/AppProviders.tsx` (`203L`)

---

## 1. Authentication & Session Boundaries

- `frontend/src/middleware.ts` enforces Supabase SSR cookie session validation across `/transactions`, `/graph`, `/accounts`, `/alerts`, `/investigations`, `/ml-lab`, and `/settings`, redirecting unauthenticated requests to `/login`.
- Only public environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_API_BASE_URL`) are exposed to client code (`src/lib/env.ts`). Privileged credentials (`SUPABASE_SECRET_KEY`, `DATABASE_URL`) remain strictly backend-only.

---

## 2. Persistent Preferences & Live Realtime Subscriptions

- **Preferences Persistence:** Theme (`obsidian` | `arctic`), default graph mode (`3d` | `2d`), node cap, and reduced-motion preferences persist in Supabase PostgreSQL `user_preferences` via FastAPI `/api/v1/preferences`—avoiding local-storage database substitutes.
- **Realtime Postgres Change Channels (`usePlatformRealtime.ts`):** Subscribes over Supabase Realtime WebSockets to changes on `suspicious_alerts`, `replay_sessions`, and `background_jobs`, triggering automatic TanStack Query invalidation for instant live updates across Dashboard, Transaction Monitor, Alerts, and Graph Intelligence.
