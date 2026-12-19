"""NetworkX financial graph analytics engine.

Maintains:
  - Directed MultiDiGraph (`MultiDiGraph`) preserving individual timestamped transfers
    between account pairs without silent collapse.
  - Aggregated weighted DiGraph (`DiGraph`) over non-self-loop edges for bounded k-hop
    exploration, community detection, centrality metrics, and temporal snapshots.
"""

import asyncio
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

import networkx as nx

from app.db.postgres import db_manager
from app.ml.scorer import risk_tier_from_score


@dataclass
class GraphDatasetCache:
    dataset_id: UUID
    multi_graph: nx.MultiDiGraph
    agg_graph: nx.DiGraph
    node_meta: dict[str, dict[str, Any]]
    communities: dict[str, str]
    pagerank: dict[str, float]
    loaded_at_utc: str


def _assemble_graph_cache_sync(
    dataset_id: UUID,
    acct_rows: list[Any],
    tx_rows: list[Any],
) -> GraphDatasetCache:
    mg = nx.MultiDiGraph()
    dg = nx.DiGraph()
    node_meta: dict[str, dict[str, Any]] = {}

    for r in acct_rows:
        cid = r["canonical_account_id"]
        meta = {
            "id": cid,
            "db_id": str(r["id"]),
            "bank_code": r["bank_code"],
            "account_label": r["account_raw"],
            "risk_score": float(r["account_risk_score"]),
            "risk_tier": r["risk_tier"],
            "total_volume_usd": float(r["total_in_usd"] + r["total_out_usd"]),
            "self_loop_count": int(r["self_loop_count"]),
            "cluster_id": r["cluster_id"],
            "alert_count": 0,
        }
        node_meta[cid] = meta
        mg.add_node(cid, **meta)
        dg.add_node(cid, **meta)

    for tx in tx_rows:
        u = tx["from_acct"]
        v = tx["to_acct"]
        amt = float(tx["amount_paid_usd"])
        risk = float(tx["risk_score"])
        flagged = bool(tx["is_flagged"])
        ts_iso = tx["tx_timestamp"].isoformat()

        mg.add_edge(
            u,
            v,
            key=str(tx["id"]),
            tx_id=str(tx["id"]),
            tx_external_id=tx["tx_external_id"],
            timestamp=ts_iso,
            amount_usd=amt,
            payment_format=tx["payment_format"],
            payment_currency=tx["payment_currency"],
            risk_score=risk,
            is_flagged=flagged,
            is_self_loop=bool(tx["is_self_loop"]),
        )
        if flagged and u in node_meta:
            node_meta[u]["alert_count"] += 1

        # Aggregated inter-account graph excludes self-loops from topological layout
        if not tx["is_self_loop"]:
            if dg.has_edge(u, v):
                e = dg[u][v]
                e["tx_count"] += 1
                e["total_amount_usd"] += amt
                if amt > e["max_amount_usd"]:
                    e["max_amount_usd"] = amt
                if risk > e["risk_score"]:
                    e["risk_score"] = risk
                if flagged:
                    e["flagged_tx_count"] += 1
                e["last_tx_ts"] = ts_iso
                if len(e["sample_tx_ids"]) < 10:
                    e["sample_tx_ids"].append(str(tx["id"]))
            else:
                dg.add_edge(
                    u,
                    v,
                    tx_count=1,
                    total_amount_usd=amt,
                    max_amount_usd=amt,
                    risk_score=risk,
                    flagged_tx_count=1 if flagged else 0,
                    primary_format=tx["payment_format"],
                    first_tx_ts=ts_iso,
                    last_tx_ts=ts_iso,
                    sample_tx_ids=[str(tx["id"])],
                )

    pagerank: dict[str, float] = {}
    communities: dict[str, str] = {}
    if dg.number_of_edges() > 0:
        try:
            pagerank = nx.pagerank(dg, alpha=0.85, max_iter=30, tol=1e-4, weight="total_amount_usd")
        except Exception:
            pagerank = {}
        try:
            undir = dg.to_undirected()
            comms = nx.community.louvain_communities(undir, weight="total_amount_usd", seed=42)
            for idx, members in enumerate(sorted(comms, key=len, reverse=True)):
                cid_str = f"CL-{idx + 1:04d}"
                for m in members:
                    communities[str(m)] = cid_str
        except Exception:
            communities = {}

    return GraphDatasetCache(
        dataset_id=dataset_id,
        multi_graph=mg,
        agg_graph=dg,
        node_meta=node_meta,
        communities=communities,
        pagerank=pagerank,
        loaded_at_utc=datetime.now(timezone.utc).isoformat(),
    )


class GraphEngineManager:
    """In-memory rebuildable NetworkX engine backed by authoritative PostgreSQL records."""

    def __init__(self) -> None:
        self._cache_by_dataset: dict[UUID, GraphDatasetCache] = {}
        self._build_lock: asyncio.Lock | None = None

    def _get_lock(self) -> asyncio.Lock:
        if self._build_lock is None:
            self._build_lock = asyncio.Lock()
        return self._build_lock

    def invalidate(self, dataset_id: UUID | None = None) -> None:
        if dataset_id is None:
            self._cache_by_dataset.clear()
        else:
            self._cache_by_dataset.pop(dataset_id, None)

    def is_ready(self) -> bool:
        return len(self._cache_by_dataset) > 0

    async def get_or_build(self, dataset_id: UUID) -> GraphDatasetCache:
        cached = self._cache_by_dataset.get(dataset_id)
        if cached is not None:
            return cached
        if db_manager.pool is None:
            raise RuntimeError("Database connection pool is unavailable.")

        async with self._get_lock():
            cached = self._cache_by_dataset.get(dataset_id)
            if cached is not None:
                return cached
            return await self._build_cache_uncached(dataset_id)

    async def _build_cache_uncached(self, dataset_id: UUID) -> GraphDatasetCache:
        if db_manager.pool is None:
            raise RuntimeError("Database connection pool is unavailable.")
        async with db_manager.pool.acquire() as conn:
            active_model_id = await conn.fetchval(
                "SELECT id FROM public.ml_models WHERE is_active = true ORDER BY created_at DESC LIMIT 1"
            )
            acct_rows = await conn.fetch(
                """
                SELECT id, canonical_account_id, bank_code, account_raw,
                       total_in_tx, total_out_tx, total_in_usd::float8, total_out_usd::float8,
                       self_loop_count, account_risk_score::float8, risk_tier, cluster_id
                FROM public.accounts
                WHERE dataset_id = $1
                """,
                dataset_id,
            )
            tx_rows = await conn.fetch(
                """
                SELECT t.id, t.tx_external_id, t.tx_timestamp, t.amount_paid_usd::float8,
                       t.payment_format, t.payment_currency, t.is_self_loop,
                       fa.canonical_account_id AS from_acct,
                       ta.canonical_account_id AS to_acct,
                       COALESCE(p.composite_risk_score::float8, 0.0) AS risk_score,
                       COALESCE(p.is_flagged, false) AS is_flagged
                FROM public.transactions t
                JOIN public.accounts fa ON fa.id = t.from_account_id
                JOIN public.accounts ta ON ta.id = t.to_account_id
                LEFT JOIN public.predictions p
                  ON p.transaction_id = t.id AND ($2::uuid IS NULL OR p.model_id = $2)
                WHERE t.dataset_id = $1
                ORDER BY t.tx_timestamp ASC, t.source_row_index ASC
                """,
                dataset_id,
                active_model_id,
            )

        cache = await asyncio.to_thread(
            _assemble_graph_cache_sync,
            dataset_id,
            acct_rows,
            tx_rows,
        )
        self._cache_by_dataset[dataset_id] = cache
        return cache

    def query_subgraph(
        self,
        cache: GraphDatasetCache,
        *,
        seed_account_id: str | None = None,
        hops: int = 2,
        max_nodes: int = 200,
        max_edges: int = 1000,
        min_risk_score: float = 0.0,
        min_amount_usd: float = 0.0,
        start_ts: str | None = None,
        end_ts: str | None = None,
    ) -> dict[str, Any]:
        dg = cache.agg_graph
        selected_nodes: list[str] = []
        seen: set[str] = set()

        def edge_matches(u: str, v: str, attr: dict[str, Any]) -> bool:
            if attr["total_amount_usd"] < min_amount_usd:
                return False
            if attr["risk_score"] < min_risk_score and (
                cache.node_meta.get(u, {}).get("risk_score", 0.0) < min_risk_score
                and cache.node_meta.get(v, {}).get("risk_score", 0.0) < min_risk_score
            ):
                return False
            if start_ts and attr["last_tx_ts"] < start_ts:
                return False
            if end_ts and attr["first_tx_ts"] > end_ts:
                return False
            return True

        if seed_account_id and seed_account_id in dg:
            q: deque[tuple[str, int]] = deque([(seed_account_id, 0)])
            seen.add(seed_account_id)
            selected_nodes.append(seed_account_id)
            while q and len(selected_nodes) < max_nodes:
                curr, depth = q.popleft()
                if depth >= hops:
                    continue
                nbr_candidates = []
                for nxt in dg.successors(curr):
                    attr = dg[curr][nxt]
                    if edge_matches(curr, nxt, attr):
                        nbr_candidates.append((attr["risk_score"], attr["total_amount_usd"], nxt))
                for prev in dg.predecessors(curr):
                    attr = dg[prev][curr]
                    if edge_matches(prev, curr, attr):
                        nbr_candidates.append((attr["risk_score"], attr["total_amount_usd"], prev))
                nbr_candidates.sort(reverse=True)
                for _, _, nbr in nbr_candidates:
                    if nbr not in seen:
                        seen.add(nbr)
                        selected_nodes.append(nbr)
                        q.append((nbr, depth + 1))
                        if len(selected_nodes) >= max_nodes:
                            break
        else:
            # Seed from highest-risk / highest-degree active accounts
            ranked = sorted(
                (
                    (
                        cache.node_meta.get(n, {}).get("risk_score", 0.0),
                        dg.degree(n),
                        cache.node_meta.get(n, {}).get("total_volume_usd", 0.0),
                        n,
                    )
                    for n in dg.nodes
                    if dg.degree(n) > 0
                ),
                reverse=True,
            )
            for _, _, _, n in ranked:
                if cache.node_meta.get(n, {}).get("risk_score", 0.0) < min_risk_score and len(selected_nodes) >= 40:
                    continue
                selected_nodes.append(n)
                seen.add(n)
                if len(selected_nodes) >= max_nodes:
                    break

        nodes_out = []
        for n in selected_nodes:
            m = cache.node_meta.get(n, {})
            r_score = float(m.get("risk_score", 0.0))
            nodes_out.append(
                {
                    "id": n,
                    "db_id": m.get("db_id"),
                    "bank_code": m.get("bank_code", ""),
                    "account_label": m.get("account_label", n),
                    "risk_score": r_score,
                    "risk_tier": risk_tier_from_score(r_score),
                    "cluster_id": cache.communities.get(n) or m.get("cluster_id"),
                    "in_degree": int(dg.in_degree(n)),
                    "out_degree": int(dg.out_degree(n)),
                    "total_volume_usd": round(float(m.get("total_volume_usd", 0.0)), 2),
                    "self_loop_count": int(m.get("self_loop_count", 0)),
                    "pagerank": round(float(cache.pagerank.get(n, 0.0)), 8),
                    "alert_count": int(m.get("alert_count", 0)),
                    "is_seed": n == seed_account_id,
                }
            )

        edges_out = []
        for u in selected_nodes:
            for v in dg.successors(u):
                if v in seen:
                    attr = dg[u][v]
                    if edge_matches(u, v, attr):
                        er = float(attr["risk_score"])
                        edges_out.append(
                            {
                                "id": f"{u}->{v}",
                                "source": u,
                                "target": v,
                                "tx_count": int(attr["tx_count"]),
                                "total_amount_usd": round(float(attr["total_amount_usd"]), 2),
                                "max_amount_usd": round(float(attr["max_amount_usd"]), 2),
                                "risk_score": round(er, 2),
                                "risk_tier": risk_tier_from_score(er),
                                "flagged_tx_count": int(attr["flagged_tx_count"]),
                                "primary_format": attr["primary_format"],
                                "first_tx_ts": attr["first_tx_ts"],
                                "last_tx_ts": attr["last_tx_ts"],
                                "sample_tx_ids": attr["sample_tx_ids"],
                                "cluster_bridge": cache.communities.get(u) != cache.communities.get(v),
                            }
                        )
                        if len(edges_out) >= max_edges:
                            break
            if len(edges_out) >= max_edges:
                break

        cluster_acc: dict[str, dict[str, Any]] = defaultdict(
            lambda: {"node_count": 0, "edge_count": 0, "risk_sum": 0.0, "total_volume_usd": 0.0}
        )
        for nd in nodes_out:
            cid = nd["cluster_id"] or "UNASSIGNED"
            c = cluster_acc[cid]
            c["node_count"] += 1
            c["risk_sum"] += nd["risk_score"]
            c["total_volume_usd"] += nd["total_volume_usd"]
        for ed in edges_out:
            cid = cache.communities.get(ed["source"]) or "UNASSIGNED"
            cluster_acc[cid]["edge_count"] += 1

        clusters_out = sorted(
            [
                {
                    "cluster_id": cid,
                    "node_count": c["node_count"],
                    "edge_count": c["edge_count"],
                    "mean_risk_score": round(c["risk_sum"] / max(c["node_count"], 1), 2),
                    "total_volume_usd": round(c["total_volume_usd"], 2),
                }
                for cid, c in cluster_acc.items()
            ],
            key=lambda x: (x["mean_risk_score"], x["node_count"]),
            reverse=True,
        )

        return {
            "meta": {
                "dataset_id": str(cache.dataset_id),
                "seed_account_id": seed_account_id,
                "node_count": len(nodes_out),
                "edge_count": len(edges_out),
                "truncated_by_budget": len(nodes_out) >= max_nodes or len(edges_out) >= max_edges,
                "max_nodes_budget": max_nodes,
                "max_edges_budget": max_edges,
            },
            "nodes": nodes_out,
            "edges": edges_out,
            "clusters": clusters_out[:25],
        }

    def get_clusters_summary(self, cache: GraphDatasetCache, limit: int = 20) -> list[dict[str, Any]]:
        dg = cache.agg_graph
        groups: dict[str, list[str]] = defaultdict(list)
        for n, cid in cache.communities.items():
            groups[cid].append(n)

        summaries = []
        for cid, members in groups.items():
            if len(members) < 2:
                continue
            member_set = set(members)
            internal_vol = 0.0
            flagged_edges = 0
            edge_cnt = 0
            for u in members:
                for v in dg.successors(u):
                    if v in member_set:
                        e = dg[u][v]
                        edge_cnt += 1
                        internal_vol += float(e["total_amount_usd"])
                        flagged_edges += int(e["flagged_tx_count"])
            risks = [float(cache.node_meta.get(m, {}).get("risk_score", 0.0)) for m in members]
            mean_r = sum(risks) / len(risks)
            status_label = (
                "requires_review"
                if flagged_edges > 0 or mean_r >= 55.0
                else "ordinary_community"
            )
            summaries.append(
                {
                    "cluster_id": cid,
                    "node_count": len(members),
                    "edge_count": edge_cnt,
                    "flagged_edge_count": flagged_edges,
                    "mean_risk_score": round(mean_r, 2),
                    "max_risk_score": round(max(risks), 2),
                    "internal_volume_usd": round(internal_vol, 2),
                    "classification_note": status_label,
                    "top_accounts": sorted(
                        members,
                        key=lambda m: cache.node_meta.get(m, {}).get("risk_score", 0.0),
                        reverse=True,
                    )[:5],
                }
            )
        summaries.sort(key=lambda x: (x["flagged_edge_count"], x["mean_risk_score"], x["node_count"]), reverse=True)
        return summaries[:limit]

    def trace_temporal_paths(
        self,
        cache: GraphDatasetCache,
        source_account_id: str,
        max_depth: int = 3,
        max_paths: int = 15,
    ) -> list[dict[str, Any]]:
        """Bounded temporal path tracing over MultiDiGraph preserving individual transfers."""
        mg = cache.multi_graph
        if source_account_id not in mg:
            return []

        results: list[dict[str, Any]] = []
        stack: list[tuple[str, str | None, list[dict[str, Any]], set[str]]] = [
            (source_account_id, None, [], {source_account_id})
        ]
        while stack and len(results) < max_paths:
            curr, prev_ts, path_edges, visited = stack.pop()
            if len(path_edges) >= 2:
                results.append(
                    {
                        "hop_count": len(path_edges),
                        "accounts": [path_edges[0]["source"]] + [e["target"] for e in path_edges],
                        "edges": path_edges,
                    }
                )
            if len(path_edges) >= max_depth:
                continue

            out_candidates = []
            for _, nxt, attr in mg.out_edges(curr, data=True):
                if attr.get("is_self_loop") or nxt in visited:
                    continue
                ts = attr["timestamp"]
                if prev_ts is not None and ts < prev_ts:
                    continue
                out_candidates.append((attr.get("risk_score", 0.0), attr["amount_usd"], nxt, attr))
            out_candidates.sort(key=lambda x: (x[0], x[1]), reverse=True)
            for _, _, nxt, attr in out_candidates[:6]:
                step = {
                    "tx_id": attr["tx_id"],
                    "source": curr,
                    "target": nxt,
                    "amount_usd": round(attr["amount_usd"], 2),
                    "timestamp": attr["timestamp"],
                    "payment_format": attr["payment_format"],
                    "risk_score": round(attr.get("risk_score", 0.0), 2),
                }
                stack.append((nxt, attr["timestamp"], path_edges + [step], visited | {nxt}))
        return results


graph_engine = GraphEngineManager()
