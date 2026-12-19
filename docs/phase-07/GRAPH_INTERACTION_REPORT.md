# FraudGraph AI — Phase 7 Graph Interaction Report

**Phase:** 7/10 — Advanced 2D/3D Visualization & Experience Refinement  
**Primary Component:** `frontend/src/components/visualization/GraphWorkspace.tsx`

---

## 1. Investigation Workflows & Controls

| Interaction Capability | Implementation Details |
|---|---|
| **Account Search & Pivot** | Typeahead query (`GET /api/v1/accounts?search=...`) sets `seedAccountId`, pivots the graph around the selected bank-scoped account, and highlights seed geometry |
| **Neighborhood Expansion (`+1 Hop`)** | Triggers `GET /api/v1/accounts/{db_id}/neighbors` and merges discovered counters/links cleanly without losing camera selection context |
| **Temporal Causal Path Trace** | Calls `GET /api/v1/graph/paths?source_account_id=...&max_depth=3` displaying monotonic multi-hop counterparty chains inside the inspector |
| **Cluster Isolation** | Selecting any NetworkX cluster dims unrelated nodes/edges across both 2D and 3D renderers simultaneously |
| **Aggregated Edge Disclosure** | Selecting any directed edge shows `tx_count`, normalized `total_amount_usd`, distinct currencies, payment formats, `first_tx_at .. last_tx_at` window, and sample transaction links without mixing raw currencies |
| **Viewport & Workspace Controls** | Fit-to-view, Camera Reset, Focus Selected Account, Collapsible Filter Drawer, and native Browser `requestFullscreen()` Investigation Mode |
| **Truncation & Status Legend** | Graph Status bar displays live visible node/edge totals, `meta.truncated` indicator when bounded at `maxNodes`, snapshot timestamp, and visual encoding legend |
