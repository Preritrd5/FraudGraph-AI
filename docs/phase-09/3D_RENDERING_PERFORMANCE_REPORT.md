# FraudGraph AI — 2D & 3D Rendering Performance Report

**Document ID:** `FG-P9-15`  
**Phase:** Phase 9/10  
**Measurement Environment:** Headless Chromium WebGL via **ANGLE SwiftShader (Software CPU Rasterizer)** (`--use-gl=angle --use-angle=swiftshader --enable-webgl`) on Windows. *(Physical discrete/integrated GPU and Firefox/WebKit FPS are unmeasured here and explicitly noted as environment limits.)*

---

## 1. Live Production `/graph` Subgraph Rendering Benchmarks

Measured on real backend `GET /api/v1/graph/explore` topologies via `requestAnimationFrame` (`2.2s` window per cap inside `frontend/tests/e2e/phase9_perf_and_lighthouse.mjs`):

| Node Cap | Visible Graph (`Nodes / Edges`) | 3D WebGL FPS *(SwiftShader)* | 3D P95 Frame (ms) | 2D Cytoscape FPS | 2D P95 Frame (ms) | JS Heap Used |
|---|---|---|---|---|---|---|
| `100` | `100` nodes / `76` edges | **`50.4 fps`** | `33.4 ms` | **`60.1 fps`** | `16.7 ms` | `45.2 MB` |
| `200` | `200` nodes / `176` edges | **`35.3 fps`** | `33.4 ms` | **`60.3 fps`** | `16.7 ms` | `45.2 MB` |
| `300` *(Default Cap)* | `300` nodes / `275` edges | **`30.8 fps`** | `33.4 ms` | **`60.2 fps`** | `16.7 ms` | `45.2 MB` |

## 2. Renderer Switch Stability & WebGL Leak Test

Measured via `phase9_comprehensive_qa.spec.ts` across **3 consecutive complete mode cycles** (`3D WebGL -> 2D Forensic -> Table View -> 3D WebGL`):

| Switch Cycle | `usedJSHeapSize` (MB) | Console / WebGL Errors |
|---|---|---|
| Cycle 1 | `77.63 MB` | `0` |
| Cycle 2 | `77.63 MB` | `0` |
| Cycle 3 | `77.63 MB` | `0` |

Net heap growth across 3 complete renderer mount/unmount cycles = **`0.00 MB`**.

## 3. Operational Scalability Controls Verified

- Default `max_nodes = 300` keeps software SwiftShader 3D above **`30 fps`** (`30.8 fps`) while 2D Cytoscape holds full **`60+ fps`**.
- `GraphWorkspace.tsx` renders an explicit `Bounded by cap (300 nodes)` badge (`graph-3d-obsidian.png`), enforces reduced-motion particle disabling, and provides automatic WebGL failure fallback to `2D Forensic` and accessible `Table View`.
- Stress scaling beyond `500–2500` nodes was **not executed in un-capped production mode** because server/UI hard-caps protect interactive usability; `300`-node progressive `+1 Hop` expansion is enforced cleanly (`FR-C17`).
