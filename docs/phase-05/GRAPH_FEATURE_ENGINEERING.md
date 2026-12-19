# FraudGraph AI — Phase 5 Graph Feature Engineering Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Modules:** `backend/app/ml/features.py`, `backend/app/ml/schema.py` (`TIER3_GRAPH_NUMERIC`, `11` features)  
**Verified Against:** `5,078,345`-row Parquet pipeline (`data/processed/hi_small_features.parquet`)

---

## 1. Strict Causal Graph State Maintenance

Unlike static graph pipelines that compute node degrees on the entire graph—leaking future laundering hubs and victim edges back into past transactions—`backend/app/ml/features.py` maintains causal incremental adjacency dictionaries strictly in `causal_order_index` order and pairs them with a bounded causal snapshot interval for global centrality:

| Feature Name | Definition & Graph Scope | Missing / Cold-Start Handling | Leakage Guard | Analytical Purpose |
|---|---|---|---|---|
| `sender_hist_out_degree` | Count of prior unique receivers paid by sender | `0.0` | Updated after current tx scoring | Identifies sudden fan-out structurers / layering hubs |
| `sender_hist_in_degree` | Count of prior unique senders paying sender | `0.0` | Updated after current tx scoring | Detects pass-through / funnel behavior |
| `receiver_hist_in_degree` | Count of prior unique senders paying receiver | `0.0` | Updated after current tx scoring | Captures fan-in collector consolidation |
| `receiver_hist_out_degree` | Count of prior unique receivers paid by receiver | `0.0` | Updated after current tx scoring | Differentiates benign merchants from pass-through mules |
| `sender_net_flow_imbalance` | $(\text{prior\_in\_usd} - \text{prior\_out\_usd}) / (1 + \text{prior\_in\_usd} + \text{prior\_out\_usd})$ | `0.0` | Prior USD totals only | Flags rapid pass-through near `0.0` imbalance |
| `pair_reciprocity_flag` | `1.0` if `(receiver -> sender)` transfer occurred strictly prior to current tx | `0.0` | Strictly prior opposite edge | Captures bilateral ping-pong / cycle initiation |
| `shared_1hop_counterparties` | $|N_{\text{prior}}(\text{sender}) \cap N_{\text{prior}}(\text{receiver})|$ | `0.0` | Computed from prior adjacency sets | Structural clustering & dense laundering clique signal |
| `sender_ego_density_approx` | Normalized local neighborhood edge density of sender prior ego network | `0.0` | Prior neighbor set | Distinguishes cohesive rings from star hubs |
| `sender_pagerank_snapshot` | Causal periodic sparse PageRank up to most recent completed snapshot boundary | Prior fallback `1/N` scaled | Uses **only** completed prior-interval graph (`scipy.sparse` power iteration) | Captures global network importance without future leakage |
| `receiver_pagerank_snapshot` | Causal periodic sparse PageRank of receiver | Prior fallback `1/N` scaled | Strictly prior completed snapshot | Measures collector downstream centrality |
| `same_community_snapshot` | `1.0` if sender and receiver shared a community ID in latest completed prior snapshot (`fast_label_propagation_communities`, bounded at 40k edges) | `0.0` | Strictly prior completed snapshot | Detects intra-syndicate / closed-loop movement |

---

## 2. Computational Scalability Engineering

Computing exact NetworkX `pagerank` and community detection naively on `5.078M` rows at frequent snapshots previously stalled excessive runtime during early prototyping. Replacing naive Python dictionary PageRank with SciPy sparse matrix power iteration and capping periodic community detection to the most recent `40,000` causal edges reduced full `5.078M`-row matrix construction (`Tier 1 + Tier 2 + Tier 3`) to `1,160.97` seconds (~`4,374 rows/sec` end-to-end single machine CPU).
