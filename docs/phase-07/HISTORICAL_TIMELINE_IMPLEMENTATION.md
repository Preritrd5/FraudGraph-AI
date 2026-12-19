# FraudGraph AI — Phase 7 Historical Timeline Implementation Report

**Phase:** 7/10 — Advanced 2D/3D Visualization & Experience Refinement  
**Integration Points:** `GraphWorkspace.tsx` (`timelineHoursBack` -> `end_ts`), `GET /api/v1/graph/explore`, Replay Controls (`/api/v1/replay/*`)

---

## 1. Historical Snapshot Scrubbing & Replay Coupling

1. **Snapshot Cutoff Scrubber (`timelineHoursBack`):** Computes an exact ISO `end_ts` cutoff relative to the dataset horizon (`summaryQuery.data.dataset.max_timestamp`) and passes `end_ts` to FastAPI `GET /api/v1/graph/explore`, constraining NetworkX subgraph edges strictly to historical events `<= end_ts`.
2. **Embedded Replay Controls inside Graph Workspace:** Connects directly to active Supabase replay sessions (`start`, `pause`, `resume`), displaying real processed/flagged progress bars via `ProgressBar` and enabling live directional 3D transaction pulse particles on active flagged paths.
3. **Methodological Integrity:** Scrubbing updates real historical transaction visibility from PostgreSQL/NetworkX snapshots rather than animating fabricated client-side timestamps.
