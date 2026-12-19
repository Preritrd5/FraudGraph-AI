# FraudGraph AI — Phase 7 Graph Realtime Integration Report

**Phase:** 7/10 — Advanced 2D/3D Visualization & Experience Refinement  
**Hook:** `frontend/src/hooks/usePlatformRealtime.ts` (`90L`)  
**Service:** Supabase Realtime WebSocket (`postgres_changes`) + TanStack Query Invalidation

---

## 1. Live Subscription Channel & Reactive Graph Synchronization

`usePlatformRealtime.ts` opens a user-scoped Supabase channel subscribing to PostgreSQL changes on:
- `suspicious_alerts`: Invalidates alerts, dashboard analytics summaries, and active graph risk markers as replay or online inference emits new alerts.
- `replay_sessions`: Updates replay session state and active 3D particle state automatically during streaming runs.
- `background_jobs`: Reflects background ML training or graph snapshot refresh job completion status inside Graph Workspace and ML Lab.

When offline or disconnected cleanly, live badges communicate actual connection status transparently rather than faking active green health lights.
