# FraudGraph AI — Realtime Integration Report

**Document ID:** `FG-P4-DOC-07`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  

---

## 1. Selective Realtime Publication (`supabase_realtime`)

To respect Supabase Free-Tier Realtime limits (`200` concurrent connections, `2M` messages/month, `100` msgs/sec), **only five low-volume operational tables** are added to `supabase_realtime`:
- `public.alerts`
- `public.replay_sessions`
- `public.ml_experiments`
- `public.investigation_cases`
- `public.background_jobs`

High-volume bulk tables (`transactions`, `predictions`) are explicitly **excluded** from Postgres Changes broadcasting.

---

## 2. Frontend Subscription Lifecycle & Live Verification

- **Frontend Hook (`frontend/src/hooks/useRealtimeStatus.ts`):** Subscribes to `postgres_changes` filtered by `owner_id=eq.${userId}`, tracks live connection state (`disconnected`, `connecting`, `subscribed`, `error`), invalidates TanStack Query caches on arrival without duplicating rows, and calls `supabase.removeChannel(channel)` on unmount.
- **Verified End-to-End Test (`test_realtime_postgres_changes_delivery_and_isolation`):**
  - Authenticated User A and User B connected to `background_jobs` via Supabase Realtime WebSockets.
  - User A inserted a real `queued` job row; **User A received the genuine WAL `INSERT` event in `1,052.0 ms`**.
  - **User B received `0` events** for User A's private record, confirming RLS-enforced Realtime isolation.
  - Both channels cleanly executed `unsubscribe()` and closed WebSockets.
- **Frontend UI Verification:** `settings-protected-arctic.png` directly observed `Realtime: subscribed` badge on the protected `/settings` console.
