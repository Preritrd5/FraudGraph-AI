# FraudGraph AI — Phase 6 Global Layout Implementation Report

**Phase:** 6/10 — Premium Frontend & Page-by-Page Development  
**Primary Component:** `frontend/src/components/layout/CommandCenterShell.tsx` (`426L`)

---

## 1. Financial Intelligence Command Center Shell

`CommandCenterShell.tsx` implements a responsive enterprise shell wrapping all protected views:

1. **Collapsible Desktop Sidebar + Mobile Drawer:**
   - Branded header (`FraudGraphLogo`) without generic decorative gradients.
   - All `7` primary navigation routes plus `Preferences & Profile` (`/settings`), highlighting the active route distinctly via semantic accent borders/fills.
   - Desktop collapse toggle (`w-16` icon-rail <-> `w-60` expanded navigation) with accessible keyboard semantics (`aria-current="page"`, tooltips/labels).
   - No unnecessary Admin module.
2. **Context-Aware Top Command Bar:**
   - Displays page title, subtitle, and `Breadcrumbs`.
   - **Live Universal Account/Tx Search:** Submits directly to `/transactions?search=...` or `/accounts?search=...` cleanly.
   - **Live Alert Access:** Queries real `suspicious_alerts` count from FastAPI (`GET /api/v1/alerts`) + Supabase Realtime updates; never displays fake badge counts.
   - **Instant Theme Toggle (`Obsidian` <-> `Arctic`):** Synchronizes React provider state immediately and persists via FastAPI/Supabase `PATCH /api/v1/preferences`.
   - **Realtime Connection Pill & User Menu:** Reflects live Supabase Realtime channel subscription status and offers sign-out via Supabase Auth.

---

## 2. Content Workspace & Responsive Grids

Each view renders inside flexible semantic surface containers using a 4px spacing system and zero horizontal page overflow across desktop (`>= 1280px`), tablet, and mobile (`375px`) viewports.
