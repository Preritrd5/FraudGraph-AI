# FraudGraph AI — Advanced 2D & 3D Visualization Architecture

**Document ID:** `FG-P2-DOC-08`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Engines:** `Cytoscape.js` (2D) + `Three.js` / `React Force Graph 3D` (3D) + `Plotly` (Charts)  

---

## 1. Shared Canonical Graph Data Contract (DTO)

Both 2D (`Cytoscape.js`) and 3D (`react-force-graph-3d`) renderers consume the **exact same canonical JSON Graph DTO** returned by FastAPI (`/api/v1/graph/...`). No duplicate graph endpoints or divergent client schemas are permitted.

```typescript
interface CanonicalGraphDTO {
  meta: {
    dataset_version_id: string;
    model_version_id: string | null;
    seed_account_id: string | null;
    time_window: { start: string; end: string }; // ISO-8601 UTC
    node_count: number;
    edge_count: number;
    truncated_by_budget: boolean;
    max_nodes_budget: number;
    max_edges_budget: number;
    applied_filters: {
      min_risk_score: number;
      min_amount_usd: number;
      max_amount_usd: number | null;
      payment_formats: string[];
      cluster_ids: string[];
    };
  };
  nodes: Array<{
    id: string;                 // canonical_account_id ("010:8000EBD30")
    bank_code: string;
    account_label: string;
    risk_score: number;         // 0..100
    risk_tier: "Low" | "Medium" | "High" | "Critical";
    raw_anomaly_score: number | null;
    cluster_id: string | null;
    in_degree: number;
    out_degree: number;
    total_volume_usd: number;
    self_loop_count: number;
    pagerank: number;
    alert_count: number;
    is_seed: boolean;
  }>;
  edges: Array<{
    id: string;                 // "{source}->{target}"
    source: string;
    target: string;
    tx_count: number;
    total_amount_usd: number;
    max_amount_usd: number;
    risk_score: number;
    risk_tier: "Low" | "Medium" | "High" | "Critical";
    flagged_tx_count: number;
    primary_format: string;
    first_tx_ts: string;
    last_tx_ts: string;
    sample_tx_ids: string[];
    cluster_bridge: boolean;
  }>;
  clusters: Array<{
    cluster_id: string;
    node_count: number;
    edge_count: number;
    mean_risk_score: number;
    total_volume_usd: number;
  }>;
}
```

---

## 2. Shared State & Synchronized 2D / 3D Rendering Pipeline

```mermaid
flowchart TB
    API["FastAPI NetworkX Subgraph API<br/>(CanonicalGraphDTO)"] --> TQ["TanStack Query Cache<br/>(Single Source of Truth)"]
    TQ --> State["GraphWorkspaceStore<br/>(mode: 2d|3d, selectedNodeId, selectedEdgeId,<br/>filters, timelineCursor, focusAccountId, sizeBy)"]
    State --> Guard{"WebGL2 Supported &<br/>User Preference != 2D?"}
    Guard -- "Yes (3D Mode)" --> FG3D["Dynamic Client Wrapper<br/>react-force-graph-3d + three (ssr: false)"]
    Guard -- "No / WebGL Fallback / 2D Mode" --> CY2D["Dynamic Client Wrapper<br/>Cytoscape.js (ssr: false)"]
    State --> A11y["Accessible Controls<br/>Account Search Combobox, Zoom/Reset Buttons,<br/>Interactive Legend, Tabular Edge Inspector"]
```

### 2.1 Mode Switching & Interaction Preservation
- Switching `3D <-> 2D` preserves `nodes`, `edges`, `selectedNodeId`, `selectedEdgeId`, `filters`, `timelineCursor`, `highlightedClusterId`, and `focusAccountId` in parent client state without triggering a re-fetch.
- **2D (`Cytoscape.js`):** Uses deterministic `cose` / `fcose` or `breadthfirst` (in Focus Mode) layouts with crisp SVG/Canvas directional arrows, badge overlays, and zoom-level label decluttering.
- **3D (`react-force-graph-3d`):** Dynamically imported via `next/dynamic(..., { ssr: false })`. Does **not** install a conflicting duplicate `three` version; accesses underlying Three.js camera/controls via `fgRef` for smooth `cameraPosition()` fly-to transitions.

### 2.2 Visual Encodings & Interactive Capabilities
- **Dynamic Node Sizing (`sizeBy`):** User toggles scaling function across `total_volume_usd`, `degree`, `risk_score`, or `alert_count` (log-clamped radius bounds so hubs never obscure neighbours).
- **Risk-Based Styling + Accessibility:** Risk tiers map to distinct semantic palette tokens for Obsidian (dark) and Arctic (light) themes, paired with node border thickness / ring halos (2D) or geometric emphasis / badge labels so status is never color-only.
- **Directed Edges & Playback:** Arrowheads indicate transfer direction (`source -> target`). Timeline scrubber (`FR-C12`, `FR-C13`) filters/highlights edges whose `[first_tx_ts, last_tx_ts]` overlap the active time cursor; optional directional particles in 3D are automatically disabled when `prefers-reduced-motion` or low-GPU mode is active.
- **Account Focus Mode & Full-Screen:** Focus Mode isolates the 1-hop or 2-hop ego-graph of `focusAccountId` (`FR-C14`). Full-screen mode expands the canvas container (`100vw x 100vh`) with collapsible floating filter and inspector rails (`FR-C15`).
- **Accessible Non-WebGL Alternative (`FR-C19`):** On WebGL context failure, headless/constrained mobile GPUs, or user accessibility toggle, the workspace seamlessly mounts `Cytoscape.js` 2D plus an accessible keyboard-navigable node/edge directory table.

---

## 3. Performance, Memory & Mobile Safeguards

1. **Never Render Full 5.08M Dataset:** Backend enforces hard graph budgets (`default max_nodes=200`, `hard cap=1,500`; `max_edges=1,500`, `hard cap=3,000`) with progressive 1-hop expansion (`FR-C09`, `FR-C17`).
2. **Lazy Loading:** `react-force-graph-3d`, `cytoscape`, and `plotly.js` load strictly on demand per route via `next/dynamic` (`ssr: false`).
3. **WebGL Resource Cleanup:** `useEffect` unmount hooks call renderer cleanup (`renderer.dispose()`, clear scene geometries/materials, `cy.destroy()`) to prevent WebGL context leaks when navigating away from `PG-03`.
4. **Mobile Controls:** Below `768px`, left filter rail and right inspector collapse into bottom drawers with `>=44px` touch targets, defaulting to `2D` or capped `3D` (`<= 250` nodes, particles off) based on device capability.
