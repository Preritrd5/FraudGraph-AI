# FraudGraph AI — Phase 8 Graph Evidence Integration Report

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Backend Implementation:** `build_historical_graph_evidence()` (`backend/app/services/explanation_service.py`) + `graph_engine` (`backend/app/graph/engine.py`)  
**Frontend Flows:** `ExplainabilityWorkbench.tsx`, `GraphWorkspace.tsx` (`?case=<case_id>` context & snapshot locker)

---

## 1. Causal NetworkX Evidence Extraction

When generating an explanation for any prediction, `build_historical_graph_evidence()`:
- Constrains NetworkX k-hop neighborhood exploration strictly via `end_ts = original tx_timestamp` so future counterparty flows never enter historical explanations.
- Extracts sender/receiver degrees, sparse PageRank score, NetworkX community ID, bounded subgraph counts, and up to `8` associated previously flagged transactions involving either counterparty.
- Records explicit provenance: `graph_scope`, `historical_snapshot_timestamp`, `model_version`, `truncated` boolean, and epistemic disclaimer stating connectivity does not prove misconduct.

---

## 2. Seamless Investigation <-> Graph Round-Trip

1. From `/investigations`, analysts click **Investigate Network (2D/3D)** (`/graph?seed=<primary_account_id>&case=<case_id>`).
2. `GraphWorkspace.tsx` activates an **Investigating Case Context** toolbar preserving 2D/3D/Table state, timeline cutoffs, and filters.
3. Clicking **Attach Graph Snapshot to Case** persists a structured `graph_snapshot` row inside `public.case_evidence` containing `view_mode`, `seed_account_id`, `hops`, `max_nodes`, filter thresholds, `end_ts`, visible `node_ids`/`edge_ids`, `truncated` disclosure, and SHA-256 digest—never treating raw UI screenshots alone as analytical provenance.
