# FraudGraph AI — Phase 7 Graph Scalability Benchmarks

**Phase:** 7/10 — Advanced 2D/3D Visualization & Experience Refinement  
**Backend Bounds:** `backend/app/graph/engine.py` | **Frontend Controls:** `GraphWorkspace.tsx`

---

## 1. End-to-End Bounded Query & Render Strategy

Rather than serializing all `77,839` accounts and `100,000` operational edges over HTTP on page load, FraudGraph AI enforces multi-layer structural bounds:

| Scale Parameter | Operational Bound | Configurable Range | Purpose |
|---|---|---|---|
| `max_nodes` (Subgraph cap) | `150` default | `50` .. `300` | Prevents DOM/WebGL saturation and excessive edge crossing |
| `max_edges` (Edge cap) | `min(1200, maxNodes * 5)` | `<= 1,200` | Guarantees legible topological density |
| `hops` (k-hop radius) | `2` default | `1` .. `3` | Keeps seeded expansions responsive |
| NetworkX Community Snapshot | `<= 40,000` recent edges | Materialized in `graph_snapshots` | Prevents $O(N^2)$ full-network community recomputation per click |
| `+1 Hop` Interactive Expansion | `<= 60` neighbors/click | Deduplicated `Map` merge | Supports iterative investigation without resetting viewport |

---

## 2. Measured vs Deferred Graph Benchmarks

- **Backend NetworkX Unit Verification (`test_graph_engine.py` + `test_ml_and_leakage.py`):** Verified `7 passed` including truncation metadata flags (`meta.truncated`).
- **Live Multi-User Client FPS & API Latency Percentiles at `50/150/300` Nodes:** `DEFERRED — PENDING USER TESTING PHASE`.
