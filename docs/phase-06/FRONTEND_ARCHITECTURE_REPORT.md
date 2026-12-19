# FraudGraph AI — Phase 6 Frontend Architecture Report

**Phase:** 6/10 — Premium Frontend & Page-by-Page Development  
**Stack:** Next.js `16.5.1` (App Router / Turbopack), React `19.3.1`, TypeScript `5.9.3`, Tailwind CSS `4.3.5`, TanStack Query `5.108.7`, TanStack Table `8.21.3`, Radix UI, Motion `15.0.2`, Plotly.js `4.3.1`  
**Build Verification:** `npm run typecheck`, `npm run lint` (`0` errors), and `npm run build` (`17` routes compiled, exit code `0`).

---

## 1. Modular Source Tree Structure

Implemented cleanly inside `frontend/src/`:
- **Routes (`src/app/`):** All `7` primary intelligence pages (`/`, `/transactions`, `/graph`, `/accounts`, `/alerts`, `/investigations`, `/ml-lab`), settings (`/settings`), auth routes (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/auth/unauthorized`), and dev visualization harness (`/dev-viz-test`).
- **Layout Shell (`src/components/layout/`):** `CommandCenterShell.tsx` (`426L`), `AuthShell.tsx` (`97L`), `FraudGraphLogo.tsx` (`70L`).
- **UI Primitives (`src/components/ui/`):** `SurfacePanel.tsx`, `Button.tsx`, `Badge.tsx`, `Input.tsx`, `RiskIndicator.tsx` (`80L`), `DataTableFoundation.tsx` (`145L`), `FeedbackStates.tsx` (`266L`), `ModalAndDrawer.tsx`, `RadixControls.tsx`.
- **Charts & Graph (`src/components/charts/`, `src/components/visualization/`):** `PlotlyChart.tsx` (`80L`, SSR-disabled dynamic wrapper), `GraphWorkspace.tsx` (`843L`), `Graph2DRenderer.tsx` (`235L`), `Graph3DRenderer.tsx` (`234L`).
- **Services, State & Realtime (`src/lib/`, `src/hooks/`, `src/types/`):** `platform.ts` (`201L`), `client.ts` (`128L`), `usePlatformRealtime.ts` (`90L`), `platform.ts` types (`280L`).
- **Route Auth Protection (`src/middleware.ts`):** Guards `/transactions`, `/graph`, `/accounts`, `/alerts`, `/investigations`, `/ml-lab`, and `/settings` via Supabase SSR session cookies.

---

## 2. Boundary Discipline

- Zero fake arrays, dummy scores, or local-storage database substitutes exist in production pages.
- Phase 8 deep Explainable AI (`KernelExplainer` full UI explanations) and full investigation case mutation/report builders display explicit **Phase 8 Pending** read-only boundaries rather than fake functional buttons.
