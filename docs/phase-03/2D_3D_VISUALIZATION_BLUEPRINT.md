# FraudGraph AI — 2D/3D Visualization & Plotly Blueprint

**Document ID:** `FG-P3-DOC-08`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  

---

## 1. 3D Network Visualization Blueprint (`Three.js` + `React Force Graph 3D`)

- **Mounting Rule:** Isolated inside `'use client'` + `next/dynamic(() => import(...), { ssr: false })` to eliminate Next.js App Router SSR `window` errors.
- **Analytical Visual Encodings (Zero Decorative Clutter):**
  - **Node Color:** Maps strictly to Risk Tier (`Low`, `Medium`, `High`, `Critical` per active Obsidian/Arctic theme).
  - **Node Size:** Dynamically mapped to user-selected metric (`Total Volume USD`, `Degree Centrality`, `Risk Score`, `Alert Count`) via log-compressed bounded radii (`[3.5, 14]`).
  - **Node Halo / Geometry Cue:** Seed node and Critical-risk hubs receive a crisp outer wireframe ring so severity is discernible independently of color hue.
  - **Directed Edges:** `source -> target` directional arrow cones (`linkDirectionalArrowLength`) with edge width scaled to $\ln(1 + \text{total\_amount\_usd})$.
  - **Directional Flow Particles:** Subtle moving pulses indicating fund-flow direction—automatically **disabled** when `prefers-reduced-motion` is active or on low-capability devices.
  - **Cluster Highlighting:** Dim non-matching community nodes (`opacity 0.15`) while preserving full opacity on highlighted cluster (`FR-C10`).
- **Camera & Memory Lifecycle:**
  - `fgRef` exposes OrbitControls (`rotate`, `zoom`, `pan`), `zoomToFit(400)`, and smooth `cameraPosition()` focus transitions on node click/search.
  - Unmount cleanup explicitly clears geometries/materials and stops simulation ticks (`pauseAnimation()` + WebGL context release).

---

## 2. 2D Investigation Graph Blueprint (`Cytoscape.js`)

- **Shared Data Contract:** Consumes the identical `CanonicalGraphDTO` (`VISUALIZATION_ARCHITECTURE.md`), preserving selected node/edge IDs, filters, and timeline state across `3D <-> 2D` switches.
- **Deterministic Analytical Layouts:** `cose` / `breadthfirst` (for Account Focus Mode), crisp directional triangle arrows, risk-based node shapes (`ellipse`, `diamond`, `triangle`, `hexagon`) matching `THEME_AND_COLOR_TOKENS.md`, and `cy.destroy()` cleanup on unmount.
- **WebGL Fallback (`FR-C19`):** On browsers lacking `WebGL2RenderingContext` or experiencing `webglcontextlost`, the workspace automatically mounts `Cytoscape.js` 2D with a clear non-blocking informational banner and full investigative parity.

---

## 3. Plotly Chart System Standards

All analytical charts (Trends, Risk Distributions, Behaviour Comparisons, PR Curves, Confusion Matrices, Feature Deviations) use `plotly.js-dist-min` + `react-plotly.js` loaded dynamically (`ssr: false`):
- **No Unnecessary 3D Charts:** Strictly crisp 2D charts (`scatter`, `bar`, `histogram`, `heatmap`) for quantitative accuracy.
- **Theme Sync:** Shared `buildPlotlyThemeLayout(theme)` helper sets transparent canvas, `Inter` / `IBM Plex Mono` fonts, subtle `--border-subtle` gridlines, high-contrast tooltips, and responsive `useResizeHandler`.
- **Accessibility:** Every chart panel provides an optional *View Data Table* toggle and descriptive `aria-label`.

---

## 4. Phase 3 Development-Only Feasibility Test Scope
Implemented on `/dev-viz-test` (strictly dev-isolated and excluded from production dashboards): loads a minimal **25-node / 30-edge topology fixture derived purely from structural `HI-Small_Trans_sample.csv` rows (zero fabricated ML predictions)** to verify WebGL init, camera controls, node selection, GPU unmount cleanup, reduced-motion toggling, WebGL-blocked handling, and Cytoscape 2D fallback.
