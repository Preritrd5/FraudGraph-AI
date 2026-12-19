# FraudGraph AI — Graph Intelligence Architecture

**Document ID:** `FG-P2-DOC-07`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Primary Graph Engine:** `NetworkX`  

---

## 1. Financial Graph Data Model

### 1.1 Directed Graph vs. Directed Multigraph Evaluation
- **Offline / Raw Event Representation:** A `MultiDiGraph` preserves every individual timestamped transaction between `u` and `v`. However, storing 5.08M raw edges in a Python `NetworkX.MultiDiGraph` consumes multi-GB RAM and slows PageRank/community traversals.
- **Selected Hybrid Architecture:**
  1. **Backend Analytical Graph (`NetworkX.DiGraph` over operational/snapshot windows):** Nodes represent canonical accounts (`from_bank:account`). Directed edges `(u -> v)` aggregate non-self-loop transactions over the active query/snapshot window with edge attributes: `tx_count`, `total_amount_usd`, `max_amount_usd`, `last_timestamp`, `primary_format`, `max_risk_score`, `flagged_count`, and bounded `sample_tx_ids[]`. Self-loops (`73.8%` `Reinvestment` in sample) are stored as node attributes (`self_loop_count`, `self_loop_usd`) rather than topology edges.
  2. **Detailed Edge Inspection (Multigraph Drill-Down):** Clicking any aggregated directed edge `(u -> v)` in the UI queries PostgreSQL `transactions` (`WHERE canonical_from = u AND canonical_to = v`) to display every individual transaction along that link without inflating in-memory `NetworkX` edge counts.

---

## 2. Computational Complexity & Incremental Update Strategy

| Operation | Complexity | Strategy to Prevent Full-Network Recompute |
|---|---|---|
| **Streaming Causal Graph Features (`FR-B06`)** | $\mathcal{O}(1)$ per tx for degrees, net flow, reciprocity; $\mathcal{O}(|E_{\text{snap}}|)$ amortized per causal bucket for PageRank/Louvain | Maintain incremental adjacency dictionaries in Python during chronological scan; recompute PageRank & greedy/Louvain communities **only** at causal snapshot boundaries (e.g., every 6 hours of dataset time) rather than per transaction. |
| **$k$-Hop Neighbourhood Expansion (`FR-B04`)** | $\mathcal{O}(b^k)$ worst case on hubs | Enforce strict query bounds: `hops` $\in \{1, 2, 3\}$, `max_nodes <= 500` (default `200`), `max_edges <= 1,500`, sorting neighbor priority by `max_risk_score DESC, total_amount_usd DESC` when hubs exceed cap. |
| **Community Detection (`FR-B07`)** | $\mathcal{O}(|V| + |E|)$ empirical via Louvain (`nx.community.louvain_communities`) | Run on undirected weighted projection of non-self-loop edges per snapshot/operational window; persist cluster assignments & cluster summary stats (`cluster_id`, `node_count`, `edge_count`, `mean_risk`, `internal_volume_usd`) in PostgreSQL/cache. |
| **Suspicious Fund Movement Tracing (`FR-B08`)** | Exponential if unbounded DFS | Bounded temporal BFS/DFS (`max_depth <= 4`, monotonic increasing edge `timestamp` within configurable $\Delta t \le 48\text{h}$, `max_paths <= 25`) detecting rapid pass-through layering chains. |
| **Temporal Snapshots (`FR-B10`)** | $\mathcal{O}(|E_w|)$ per time slice | Materialize time-bucketed subgraph DTOs / PostgreSQL time-range queries for timeline playback (`FR-C12`). |

---

## 3. Graph Analytics Capabilities

1. **Account Relationship Analysis (`FR-B02`):** Computes bilateral inflow/outflow ratio, transaction count, active span, shared counterparties, and mutual reciprocity flag.
2. **Suspicious Cluster Discovery (`FR-B05`):** Ranks Louvain communities by composite **Cluster Suspicion Density** (fraction of flagged edges + mean node risk + cross-bank cycle density).
3. **Graph-Based Account Risk (`FR-B09`):** Computes a node's structural exposure from **historical/active neighbour risk scores** and centrality percentiles—explicitly excluding ground-truth `is_laundering` labels from live feature inputs to prevent target leakage.
4. **Canonical Graph Versioning:** Every graph summary/snapshot links to `(dataset_version_id, model_version_id, snapshot_cutoff_ts)` so investigators and ML experiments reference identical network state.
