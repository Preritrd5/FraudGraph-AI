"""Automated tests for NetworkX MultiDiGraph + DiGraph engine & bounded CanonicalGraphDTO."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
from uuid import uuid4

import networkx as nx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.graph.engine import GraphDatasetCache, GraphEngineManager


def _build_synthetic_cache() -> tuple[GraphDatasetCache, dict[str, str]]:
    ds_id = uuid4()
    mg = nx.MultiDiGraph()
    dg = nx.DiGraph()
    base_ts = datetime(2022, 9, 10, 8, 0, tzinfo=timezone.utc)

    accts = {name: f"010:ACC_{name}" for name in ("A", "B", "C", "D", "E")}
    node_meta = {}
    for name, cid in accts.items():
        attrs = {
            "id": cid,
            "db_id": str(uuid4()),
            "bank_code": "010",
            "account_label": f"ACC_{name}",
            "risk_score": 88.0 if name in ("A", "B") else 15.0,
            "risk_tier": "Critical" if name in ("A", "B") else "Low",
            "total_volume_usd": 22_000.0,
            "self_loop_count": 1,
            "cluster_id": "CL-0001" if name in ("A", "B", "C") else "CL-0002",
            "alert_count": 1 if name in ("A", "B") else 0,
        }
        node_meta[cid] = attrs
        mg.add_node(cid, **attrs)
        dg.add_node(cid, **attrs)

    edges = [
        # Two separate transfers between A -> B (must both survive in MultiDiGraph)
        (accts["A"], accts["B"], base_ts, 5000.0, 91.0, True),
        (accts["A"], accts["B"], base_ts + timedelta(hours=1), 7500.0, 93.0, True),
        # Multi-hop causal chain A -> B -> C -> D (increasing timestamps)
        (accts["B"], accts["C"], base_ts + timedelta(hours=2), 4200.0, 75.0, True),
        (accts["C"], accts["D"], base_ts + timedelta(hours=3), 4000.0, 35.0, False),
        # Non-causal edge B -> E occurring BEFORE A -> B (must NOT appear in trace starting at A)
        (accts["B"], accts["E"], base_ts - timedelta(hours=5), 900.0, 12.0, False),
    ]

    for idx, (u, v, ts, amt, risk, flagged) in enumerate(edges):
        tx_id = str(uuid4())
        ts_iso = ts.isoformat()
        mg.add_edge(
            u, v, key=tx_id, tx_id=tx_id, tx_external_id=f"tx_{idx}",
            timestamp=ts_iso, amount_usd=amt, payment_format="ACH", payment_currency="US Dollar",
            risk_score=risk, is_flagged=flagged, is_self_loop=False,
        )
        if dg.has_edge(u, v):
            e = dg[u][v]
            e["tx_count"] += 1
            e["total_amount_usd"] += amt
            e["max_amount_usd"] = max(e["max_amount_usd"], amt)
            e["risk_score"] = max(e["risk_score"], risk)
            if flagged:
                e["flagged_tx_count"] += 1
            e["last_tx_ts"] = ts_iso
            e["sample_tx_ids"].append(tx_id)
        else:
            dg.add_edge(
                u, v, tx_count=1, total_amount_usd=amt, max_amount_usd=amt,
                risk_score=risk, flagged_tx_count=1 if flagged else 0,
                primary_format="ACH", first_tx_ts=ts_iso, last_tx_ts=ts_iso,
                sample_tx_ids=[tx_id],
            )

    comms = {
        accts["A"]: "CL-0001", accts["B"]: "CL-0001", accts["C"]: "CL-0001",
        accts["D"]: "CL-0002", accts["E"]: "CL-0002",
    }
    cache = GraphDatasetCache(
        dataset_id=ds_id,
        multi_graph=mg,
        agg_graph=dg,
        node_meta=node_meta,
        communities=comms,
        pagerank={cid: 0.2 for cid in accts.values()},
        loaded_at_utc="2026-12-13T00:00:00Z",
    )
    return cache, accts


def test_multigraph_edge_preservation_and_bounded_exploration() -> None:
    mgr = GraphEngineManager()
    cache, accts = _build_synthetic_cache()

    assert cache.multi_graph.number_of_edges() == 5
    assert cache.agg_graph.number_of_edges() == 4
    assert cache.agg_graph[accts["A"]][accts["B"]]["tx_count"] == 2
    assert cache.agg_graph[accts["A"]][accts["B"]]["total_amount_usd"] == 12500.0

    dto = mgr.query_subgraph(
        cache,
        seed_account_id=accts["A"],
        hops=2,
        max_nodes=3,
        max_edges=4,
    )
    assert "meta" in dto
    assert len(dto["nodes"]) <= 3
    assert len(dto["edges"]) <= 4
    assert len(dto["clusters"]) >= 1


def test_temporal_path_tracing_enforces_causal_order() -> None:
    mgr = GraphEngineManager()
    cache, accts = _build_synthetic_cache()

    paths = mgr.trace_temporal_paths(cache, source_account_id=accts["A"], max_depth=3)
    # Path A -> B -> C -> D is causal; B -> E (base_ts - 5h) must NEVER be traced from A
    assert len(paths) >= 1
    for p in paths:
        assert accts["E"] not in p["accounts"]
        assert p["hop_count"] >= 2
