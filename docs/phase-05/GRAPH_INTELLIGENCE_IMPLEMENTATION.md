# FraudGraph AI — Phase 5 Graph Intelligence Implementation Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Module:** `backend/app/graph/engine.py` (Primary Graph Engine: `NetworkX` `MultiDiGraph` / `DiGraph`)  
**Unit Test Verification:** `backend/tests/test_graph_engine.py` + `test_ml_and_leakage.py` (`7 passed`)

---

## 1. Directed Multi-Graph Architecture

Financial flows frequently carry multiple discrete transfers between the same `(sender, receiver)` pair over different timestamps, payment rails, and currencies. `backend/app/graph/engine.py` builds a bounded in-memory NetworkX `MultiDiGraph` over the Supabase operational slice (avoiding full `5.078M` recomputation per request):
- **Nodes:** Canonical accounts keyed by `account_key` (`{bank_code}:{account_raw}`), carrying `db_id` (PostgreSQL UUID), `bank_code`, `risk_score`, `risk_tier`, `total_volume_usd`, `in_degree`, `out_degree`, `pagerank_score`, `community_id`, `flagged_tx_count`, and `is_seed`.
- **Directed Edges (`CanonicalGraphEdge`):** Aggregated per directed `(source_account_key, target_account_key)` window with explicit disclosure of `tx_count`, `total_amount_usd`, `flagged_tx_count`, `risk_score` (max), `payment_formats`, `currencies`, `first_tx_at`, `last_tx_at`, and `sample_tx_ids`. Different currencies are never summed blindly into raw currency totals; normalized USD aggregates are labeled explicitly alongside original currency sets.

---

## 2. Analytical Graph Services & Canonical DTOs

1. **Bounded k-Hop Neighborhood Explorer (`GET /api/v1/graph/explore`):**
   - Accepts `seed_account_id`, `hops` (`1..3`), `max_nodes` (`<= 300`), `max_edges`, `min_risk_score`, `min_amount_usd`, `start_ts`, `end_ts`, and `cluster_id`.
   - When `seed_account_id` is omitted, deterministically seeds from top highest-risk flagged hubs in the active operational slice so `/graph` renders an immediate analytical investigation subgraph instead of a random graph.
   - Enforces hard truncation flags (`meta.truncated`, `meta.total_available_nodes`, `meta.snapshot_timestamp`) communicated visibly in the UI.
2. **Community & Suspicious Cluster Discovery (`GET /api/v1/graph/clusters`):**
   - Runs NetworkX weighted community detection on the active bounded undirected projection (`fast_label_propagation_communities` / Louvain-style density clustering up to `40,000` edges, backed by PostgreSQL `graph_snapshots` persistence).
   - Computes cluster severity rank (`critical_accounts`, `avg_risk_score`, `flagged_tx_count`, `total_volume_usd`, `density`).
3. **Temporal Multi-Hop Path Tracing (`GET /api/v1/graph/paths`):**
   - Traces causal directed walks (`t_1 <= t_2 <= ... <= t_k` within bounded depth `max_depth <= 4`) starting from `source_account_id` to detect temporal layering, scatter-gather, and cycle pass-through sequences without violating timestamp monotonicity.
4. **Graph Snapshot Persistence (`POST /api/v1/graph/snapshots/refresh`):**
   - Recomputes PageRank and cluster statistics and persists snapshot metadata inside Supabase PostgreSQL `graph_snapshots`.

---

## 3. Performance & Memory Bounds

Full-graph NetworkX recomputation on every API call would saturate single-worker latency. `engine.py` bounds subgraphs strictly to `max_nodes <= 300` (`default=150`), uses pre-aggregated PostgreSQL views/tables, and caches active operational graph slices cleanly in backend memory alongside materialized `graph_snapshots` in PostgreSQL.
