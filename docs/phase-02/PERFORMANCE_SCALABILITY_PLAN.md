# FraudGraph AI — Performance & Scalability Plan

**Document ID:** `FG-P2-DOC-16`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  

> [!NOTE]
> All memory, storage, and timing figures below are **pre-implementation architectural estimates** based on observed 49,999-row sample sizes, Hugging Face file sizes, and documented Supabase quotas—not achieved benchmarks. Actual benchmarking occurs in Phase 5 and Phase 9.

---

## 1. Resource Estimates Across Subsystems

| Subsystem | Estimated Scale / Footprint | Primary Bottleneck | Mitigation & Architectural Bound |
|---|---|---|---|
| **Raw & Parquet Dataset Storage** | Raw `HI-Small_Trans.csv`: `475.7 MB`; Sorted Parquet + pattern index: `~160–240 MB` (est.) | Local disk & RAM during initial sort of 5.08M rows (~1.5–2.5 GB RAM in Pandas with `float32`/categoricals) | Stream/chunk CSV ingestion, downcast types immediately, persist partitioned Parquet for ML Lab reuse |
| **Supabase PostgreSQL Ingestion** | Operational slice: `150K` txs + `100K` accounts + predictions/alerts/cases $\approx$ **`~178 MB` (est.)** | **500 MB Free-Tier DB cap** & network round-trip latency | Bounded contiguous multi-day slice in PostgreSQL; batch `COPY` / multi-row inserts (`1,000`–`5,000` rows/batch) via Supavisor pool |
| **Causal Feature Engineering** | Single chronological pass over 5.08M sorted rows: `O(N)` time, `~0.5–1.5 GB` state dicts (est.) | Pure-Python row loops over 5M rows | Vectorize Tier 1 in Pandas/NumPy; use `itertuples(index=False)` + compact integer/deque structures for Tier 2/3 state |
| **`OneClassSVM` Training** | Budget $n \in \{5\text{k}, 10\text{k}, 25\text{k}, 50\text{k}\}$ normal rows; est. seconds to a few minutes depending on $n$ and $\gamma$ | LIBSVM $\mathcal{O}(n^2)\text{–}\mathcal{O}(n^3)$ scaling | Hard training sample budget cap (`<= 100,000`), `cache_size=1024`, async background runner |
| **Batch & Replay Inference** | Single tx: target $\le 50\text{ ms}$ p95; Batch: target $\ge 500\text{ tx/s}$ | Repeating feature assembly or DB round-trips per single row | Keep active `.joblib` pipeline + operational account/graph caches warm in FastAPI memory; batch replay DB writes (100–500 rows/tx) |
| **NetworkX Graph Processing** | Operational window (`~50K–100K` non-self edges); $k$-hop query target $\le 500\text{ ms}$ p95 | Unbounded BFS/Louvain on dense hubs | Exclude self-loops (`73.8%` of sample); cap `hops <= 3`, `max_nodes <= 1500`; compute Louvain/PageRank at causal snapshot boundaries only |
| **2D / 3D Browser Rendering** | Default `200`–`500` nodes (`1,500` hard max); target `30–60 FPS` 3D | WebGL draw calls, physics ticks, Plotly bundle size | Progressive hop expansion, reduced-motion particle toggle, WebGL cleanup on unmount, automatic 2D Cytoscape fallback |
| **Supabase Realtime** | Alerts + replay ticks + training jobs (`< 5,000` msgs per demo session) | Free Tier `200` concurrent conns / `2M` msgs/mo | Selective table subscriptions only; never broadcast raw transaction bulk inserts |
| **Report Generation** | Markdown/JSON/print-HTML per case (`< 200 KB` per report) | Heavy PDF headless rendering dependencies | Generate lightweight server-side Markdown/JSON + styled print-ready HTML stored in private `reports/` bucket |

---

## 2. Caching, Pooling & Code-Splitting Strategy

1. **Database Connection Pooling:** FastAPI `asyncpg` pool bounded (`min_size=2, max_size=10`) against Supabase Supavisor pooler (`DATABASE_URL`).
2. **Controlled In-Memory Backend Cache:** Active `.joblib` pipeline, current dataset's active `NetworkX.DiGraph`, and rolling account behavioural dictionaries cached in FastAPI lifespan state (explicitly marked as rebuildable derived caches—never authoritative persistence).
3. **Frontend Bundle & Code Splitting:** Route-based splitting in Next.js App Router + `next/dynamic` (`ssr: false`) on `react-force-graph-3d`, `cytoscape`, and `plotly.js` keeps non-3D pages lean for `LCP <= 2.5s` and `Lighthouse >= 90` targets.
4. **Pagination & Query Discipline:** Every ledger/account/alert endpoint enforces server-side pagination (`page_size <= 200`) and B-tree index usage.
