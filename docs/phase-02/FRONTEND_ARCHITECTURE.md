# FraudGraph AI — Frontend Architecture

**Document ID:** `FG-P2-DOC-13`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Framework:** Next.js App Router (TypeScript + Tailwind CSS)  

---

## 1. Route Architecture (10 Page Groups)

```text
app/
├── (auth)/
│   ├── login/page.tsx               # PG-08: Sign in
│   ├── register/page.tsx            # PG-08: Investigator sign up
│   ├── forgot-password/page.tsx     # PG-08: Password recovery
│   └── auth/callback/route.ts       # Supabase PKCE/session callback
├── (command-center)/                # Protected AppShell layout (middleware + server guard)
│   ├── layout.tsx                   # Persistent sidebar, top telemetry bar, Realtime provider
│   ├── dashboard/page.tsx           # PG-01: Intelligence Dashboard
│   ├── monitor/page.tsx             # PG-02: Transaction Monitor & Replay
│   ├── graph/page.tsx               # PG-03: Graph Intelligence (2D/3D)
│   ├── accounts/page.tsx            # PG-04: Account Search & Intelligence
│   ├── accounts/[id]/page.tsx       # PG-04: Account Forensic Profile
│   ├── alerts/page.tsx              # PG-05: Suspicious Activity Alerts
│   ├── cases/page.tsx               # PG-06: Fraud Investigation Workspace
│   ├── cases/[id]/page.tsx          # PG-06: Active Case 3-Pane View
│   ├── ml-lab/page.tsx              # PG-07: Machine Learning Laboratory
│   └── settings/page.tsx            # PG-09: Preferences & Session Settings
├── error.tsx                        # PG-10: Error boundary
├── not-found.tsx                    # PG-10: 404 state
└── globals.css                      # Theme CSS variables (Obsidian / Arctic)
```

---

## 2. Server vs. Client Component Boundaries

- **Server Components (Default):** Page shells, initial session verification (`createServerClient` from `@supabase/ssr`), initial theme/preference hydration from PostgreSQL (preventing theme flash without `localStorage`), and metadata.
- **Client Components (`'use client'`):**
  - Data tables (`@tanstack/react-table`), interactive filters, TanStack Query providers, Realtime listeners, Radix UI interactive modals/drawers, and Motion transitions.
  - **Dynamic `ssr: false` Isolation Boundaries:** `ForceGraph3DCanvas.tsx` (`react-force-graph-3d`), `Cytoscape2DCanvas.tsx` (`cytoscape`), and `PlotlyChart.tsx` (`react-plotly.js` / `plotly.js`) are strictly wrapped in `next/dynamic(..., { ssr: false })` with geometry-matched skeletons (`CLS <= 0.1`).

---

## 3. State Management & Data Synchronization

| State Type | Mechanism | Rationale |
|---|---|---|
| **Server / API Cache** | `@tanstack/react-query` | Caching, background invalidation, pagination prefetching, optimistic alert triage updates with rollback |
| **Realtime Events** | `RealtimeProvider` (Supabase channel subscriptions) | Subscribes selectively to `alerts`, `replay_sessions`, `ml_experiments`, `investigation_cases`; invalidates matching TanStack Query keys on event |
| **URL / Investigation Context** | Next.js `searchParams` | Preserves cross-page forensic pivots (`?seed=010:8000EBD30`, `?tx=...`, `?mode=2d`) across refreshes and shareable deep links |
| **Persistent User Settings** | PostgreSQL `user_preferences` | Synced via `/api/v1/preferences` and injected via CSS data-attributes (`data-theme="obsidian" | "arctic"`, `data-reduced-motion="true" | "false"`) |
| **Ephemeral Canvas State** | Local React / Context store inside `GraphWorkspace` | Selected node/edge, camera trigger, timeline playhead, cluster highlight |

---

## 4. Theme, Accessibility & Responsive Architecture

- **Theme Management:** Dual **Obsidian Intelligence** (dark) and **Arctic Intelligence** (light) CSS custom property palettes applied on `<html>` (`data-theme`) so Tailwind classes, Radix portals, Plotly layout templates, Cytoscape stylesheets, and Three.js scene backgrounds stay 100% synchronized.
- **Accessibility (`WCAG 2.2 AA`):**
  - Skip-to-content link, semantic `<nav>`, `<main>`, `<aside>` landmarks, focus-trap management in Radix dialogs/drawers, `aria-live="polite"` alert announcements.
  - Accessible tabular data toggles / node-combobox alternatives for every Plotly chart and 3D graph.
  - Global `prefers-reduced-motion` + DB preference toggle disables Motion animations and 3D graph link particles.
- **Responsive Breakpoints:** Mobile (`375px`, bottom sheet drawers & single-column stack), Tablet (`768px`, collapsible rail), Laptop (`1024px–1279px`), Desktop Command Center (`1280px–1920px+`).
- **Note on Phase 3:** Exact hex tokens, typography pairing, and visual wireframes are deferred to **Phase 3** as required.
