# FraudGraph AI — Graph Analytics Verification

**Document ID:** `FG-P9-08`  
**Phase:** Phase 9/10

---

## 1. NetworkX Engine Verification

| Capability | Measured Operational Scale / Evidence | Status |
|---|---|---|
| **MultiDiGraph Topology** | `77,839` nodes, `100,000` directed edges (`MultiDiGraph` preserving parallel transfers; `test_multigraph_edge_preservation_and_bounded_exploration` PASSED) | **PASS** |
| **Cold Cache Construction (`BUG-P9-02` Resolved)** | Eliminated `LEFT JOIN LATERAL` correlated scan (`~75s`) via single `active_model_id` hash join + `asyncio.Lock` -> **`5.6s` cold build** (`~13.4x` speedup) + automatic `_bg_warmup()` at FastAPI startup | **PASS** |
| **Bounded Subgraph Query (`GET /api/v1/graph/explore`)** | `max_nodes=300`, `max_edges=600` measured **`314.48ms` P50** / **`335.01ms` P95** (`api_latency_benchmarks.json`) | **PASS** |
| **Community Analytics** | `27,935` detected communities (`CL-0001` = `2,211` accounts / `2,210` edges / `3,746` flagged / `47.2` mean risk visible in `dashboard-obsidian.png`) | **PASS** |
| **Causal Temporal Path Tracing** | Enforces non-decreasing transfer timestamps (`test_temporal_path_tracing_enforces_causal_order` PASSED) | **PASS** |
| **Currency Integrity** | Never combines disparate native currencies directly; exposes normalized USD equivalents (`total_amount_usd`) alongside edge disclosure banner | **PASS** |
