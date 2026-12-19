# FraudGraph AI — Phase 7 Graph State Architecture Report

**Phase:** 7/10 — Advanced 2D/3D Visualization & Experience Refinement  
**Primary Coordinator:** `frontend/src/components/visualization/GraphWorkspace.tsx` (`843L`)  
**Shared Contract:** `CanonicalGraphDTO`, `CanonicalGraphNode`, `CanonicalGraphEdge` (`frontend/src/types/platform.ts`)

---

## 1. Unified 2D / 3D / Accessible Table State Model

All three graph views consume a single merged graph projection (`mergedGraph`) inside `GraphWorkspace.tsx` via TanStack Query (`["graph", "explore", seedAccountId, hops, maxNodes, minRiskScore, minAmountUsd, endTsParam]`) combined with deduplicated expanded neighborhood merges (`expandedData` keyed in `Map` by node/edge `id`):

- **Preserved State Across Mode Switches (`3D <-> 2D <-> Table`):**
  - Active seed account (`seedAccountId`) & hop depth (`hops` in `1..3`).
  - Render node cap (`maxNodes`, initialized from Supabase `user_preferences.graph_node_cap`).
  - Risk floor (`minRiskScore`), USD amount floor (`minAmountUsd`), and historical timeline cutoff (`timelineHoursBack` -> `endTsParam`).
  - Highlighted cluster filter (`highlightedClusterId`).
  - Selected node (`selectedNode`), selected edge (`selectedEdge`), and traced temporal paths (`tracedPaths`).
- **React 19 State Hygiene:** WebGL capability checks use `useSyncExternalStore` cleanly without cascading synchronous `setState` effects; `ForceLink` endpoints in `Graph3DRenderer.tsx` normalize mutated Three.js node objects back to string `source`/`target` IDs on edge selection.
