# FraudGraph AI — Graph Analytics & Explainable AI Technical Report

**Document ID:** `FG-P10-07`

---

## 1. NetworkX Graph Intelligence Architecture ([engine.py](file:///C:/Users/Ananya/FraudGraph-AI/backend/app/graph/engine.py))

- **Operational MultiDiGraph Scale:** `77,839` canonical `bank:account` nodes, `100,000` chronological operational transactions, **`27,935` weighted Louvain communities** detected across non-self-loop directed transfer edges.
- **Non-Blocking Computation:** Asynchronous startup / cold rebuild wraps synchronous `nx.pagerank` & `nx.community.louvain_communities` inside `await asyncio.to_thread(_assemble_graph_cache_sync, ...)` protected by `asyncio.Lock` (`5.6s` vs prior `75s` blocking `LATERAL` SQL; `explore` P50 `314.48 ms`).
- **Causal Guarantees:** Self-loops (`591,212` `Reinvestment` events in full CSV) are tracked as account attributes rather than inter-account topology; temporal path tracing and timeline scrubbing strictly enforce `edge.timestamp <= cutoff_ts`.
- **Unified Rendering:** Identical canonical Graph DTO feeds **Three.js / React Force Graph 3D** (`30.8 FPS` SwiftShader at `300` nodes), **Cytoscape.js 2D Forensic** (`60.2 FPS`), and the **Accessible Table** fallback.

## 2. Three-Layer Genuine Explainable AI ([explanation_service.py](file:///C:/Users/Ananya/FraudGraph-AI/backend/app/services/explanation_service.py))

| Explanation Layer | Mathematical Method | Guardrails & Honest Scope |
|---|---|---|
| **Layer 1 — Statistical Deviation** | Median, IQR & robust Z-score vs normal training distribution & sender history | Never presented as SVM feature causality |
| **Layer 2 — Model-Specific Sensitivity** | Direct counterfactual permutation (`feature_j -> normal median`) evaluated through `model.decision_function()`, plus optional constrained `shap.KernelExplainer` (`kmeans K=25`) | On-demand SHAP benchmarked at `110.09–850.54 ms/tx` so synchronous alerts stay sub-15ms; `calibrated_probability` locked to `null` |
| **Layer 3 — Causal Graph Context** | Strictly `< t` 1-hop sender/receiver counterparties, reciprocity, and Louvain community risk density | Framed strictly as supporting investigative evidence (`FR-D10`) |
