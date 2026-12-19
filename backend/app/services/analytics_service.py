"""Real-data analytical queries powering the Intelligence Dashboard & ML Comparison."""

from __future__ import annotations

import asyncio
import json
import logging
import time
from typing import Any
from uuid import UUID

import asyncpg

from app.graph.engine import graph_engine

logger = logging.getLogger(__name__)

_ANALYTICS_TTL_SEC = 1800.0
_analytics_ttl_cache: dict[tuple[Any, ...], tuple[float, Any]] = {}
_analytics_locks: dict[tuple[Any, ...], asyncio.Lock] = {}


def _key_lock(ckey: tuple[Any, ...]) -> asyncio.Lock:
    lock = _analytics_locks.get(ckey)
    if lock is None:
        lock = asyncio.Lock()
        _analytics_locks[ckey] = lock
    return lock


def invalidate_analytics_cache() -> None:
    _analytics_ttl_cache.clear()


async def resolve_target_dataset_id(
    pool: asyncpg.Pool,
    dataset_id: UUID | None = None,
    user_id: UUID | None = None,
) -> UUID | None:
    if dataset_id is None:
        hit = _analytics_ttl_cache.get(("default_ds",))
        if hit and (time.monotonic() - hit[0]) < _ANALYTICS_TTL_SEC:
            return hit[1]
    async with pool.acquire() as conn:
        if dataset_id is not None:
            if user_id is not None:
                return await conn.fetchval(
                    "SELECT id FROM public.datasets WHERE id = $1 AND (is_shared = true OR uploaded_by = $2)",
                    dataset_id,
                    user_id,
                )
            return await conn.fetchval("SELECT id FROM public.datasets WHERE id = $1", dataset_id)
        ds_id = await conn.fetchval(
            """
            SELECT id FROM public.datasets
            WHERE is_shared = true
            ORDER BY is_active DESC, created_at DESC
            LIMIT 1
            """
        )
        _analytics_ttl_cache[("default_ds",)] = (time.monotonic(), ds_id)
        return ds_id


async def get_dashboard_summary(
    pool: asyncpg.Pool,
    dataset_id: UUID | None = None,
    user_id: UUID | None = None,
) -> dict[str, Any]:
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=user_id)
    if target_ds is None:
        return {
            "dataset": None,
            "total_source_transactions": 0,
            "monitored_transactions": 0,
            "scored_transactions": 0,
            "suspicious_transactions": 0,
            "uncertain_boundary_transactions": 0,
            "suspicious_rate_pct": 0.0,
            "total_accounts": 0,
            "high_risk_accounts": 0,
            "open_alerts": 0,
            "critical_alerts": 0,
            "mean_risk_score": 0.0,
            "p95_risk_score": 0.0,
            "active_model": None,
            "latest_replay": None,
        }

    ckey = ("summary", str(target_ds))
    hit = _analytics_ttl_cache.get(ckey)
    if hit and (time.monotonic() - hit[0]) < _ANALYTICS_TTL_SEC:
        return hit[1]

    async with _key_lock(ckey):
        hit = _analytics_ttl_cache.get(ckey)
        if hit and (time.monotonic() - hit[0]) < _ANALYTICS_TTL_SEC:
            return hit[1]
        async with pool.acquire() as conn:
            ds_row = await conn.fetchrow(
                """
                SELECT id, name, source_type, total_rows, operational_rows, illicit_count,
                       min_timestamp, max_timestamp
                FROM public.datasets WHERE id = $1
                """,
                target_ds,
            )
            active_model = await conn.fetchrow(
                """
                SELECT m.id, m.version_tag, m.decision_threshold, m.boundary_epsilon,
                       e.algorithm, e.feature_tier, e.normal_sample_limit
                FROM public.ml_models m
                JOIN public.ml_experiments e ON e.id = m.experiment_id
                WHERE m.is_active = true
                ORDER BY m.created_at DESC
                LIMIT 1
                """
            )
            tx_cnt = await conn.fetchval(
                "SELECT count(*) FROM public.transactions WHERE dataset_id = $1", target_ds
            )
            acct_agg = await conn.fetchrow(
                """
                SELECT count(*) AS total_accounts,
                       count(*) FILTER (WHERE risk_tier IN ('High', 'Critical')) AS high_risk_accounts
                FROM public.accounts WHERE dataset_id = $1
                """,
                target_ds,
            )
            alert_agg = await conn.fetchrow(
                """
                SELECT count(*) FILTER (WHERE status != 'dismissed') AS open_alerts,
                       count(*) FILTER (WHERE severity = 'Critical' AND status != 'dismissed') AS critical_alerts
                FROM public.alerts WHERE dataset_id = $1
                """,
                target_ds,
            )

            if active_model is not None:
                pred_agg = await conn.fetchrow(
                    """
                    SELECT count(*) AS scored_cnt,
                           count(*) FILTER (WHERE p.is_flagged = true) AS flagged_cnt,
                           count(*) FILTER (WHERE p.is_uncertain_boundary = true) AS uncertain_cnt,
                           COALESCE(AVG(p.composite_risk_score)::float8, 0.0) AS mean_risk,
                           COALESCE(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY p.composite_risk_score)::float8, 0.0) AS p95_risk
                    FROM public.predictions p
                    JOIN public.transactions t ON t.id = p.transaction_id
                    WHERE t.dataset_id = $1 AND p.model_id = $2
                    """,
                    target_ds,
                    active_model["id"],
                )
            else:
                pred_agg = {
                    "scored_cnt": 0,
                    "flagged_cnt": 0,
                    "uncertain_cnt": 0,
                    "mean_risk": 0.0,
                    "p95_risk": 0.0,
                }

            replay_row = await conn.fetchrow(
                """
                SELECT id, status, speed_multiplier::float8, processed_count, alerts_generated, updated_at
                FROM public.replay_sessions
                WHERE dataset_id = $1
                ORDER BY updated_at DESC
                LIMIT 1
                """,
                target_ds,
            )

        scored_cnt = int(pred_agg["scored_cnt"])
        flagged_cnt = int(pred_agg["flagged_cnt"])
        susp_rate = round((flagged_cnt / scored_cnt) * 100.0, 3) if scored_cnt > 0 else 0.0

        result = {
            "dataset": dict(ds_row) if ds_row else None,
            "total_source_transactions": int(ds_row["total_rows"]) if ds_row else 0,
            "monitored_transactions": int(tx_cnt or 0),
            "scored_transactions": scored_cnt,
            "suspicious_transactions": flagged_cnt,
            "uncertain_boundary_transactions": int(pred_agg["uncertain_cnt"]),
            "suspicious_rate_pct": susp_rate,
            "total_accounts": int(acct_agg["total_accounts"]),
            "high_risk_accounts": int(acct_agg["high_risk_accounts"]),
            "open_alerts": int(alert_agg["open_alerts"]),
            "critical_alerts": int(alert_agg["critical_alerts"]),
            "mean_risk_score": round(float(pred_agg["mean_risk"]), 2),
            "p95_risk_score": round(float(pred_agg["p95_risk"]), 2),
            "active_model": dict(active_model) if active_model else None,
            "latest_replay": dict(replay_row) if replay_row else None,
        }
        _analytics_ttl_cache[ckey] = (time.monotonic(), result)
        return result


async def get_risk_trends(
    pool: asyncpg.Pool,
    dataset_id: UUID | None = None,
    bucket_hours: int = 6,
    user_id: UUID | None = None,
) -> list[dict[str, Any]]:
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=user_id)
    if target_ds is None:
        return []

    ckey = ("trends", str(target_ds), bucket_hours)
    hit = _analytics_ttl_cache.get(ckey)
    if hit and (time.monotonic() - hit[0]) < _ANALYTICS_TTL_SEC:
        return hit[1]

    async with _key_lock(ckey):
        hit = _analytics_ttl_cache.get(ckey)
        if hit and (time.monotonic() - hit[0]) < _ANALYTICS_TTL_SEC:
            return hit[1]
        async with pool.acquire() as conn:
            active_model_id = await conn.fetchval(
                "SELECT id FROM public.ml_models WHERE is_active = true LIMIT 1"
            )
            rows = await conn.fetch(
                """
                SELECT
                  to_timestamp(floor(extract(epoch from t.tx_timestamp) / ($2 * 3600)) * ($2 * 3600)) AS bucket_start,
                  count(*) AS tx_count,
                  COALESCE(SUM(t.amount_paid_usd)::float8, 0.0) AS volume_usd,
                  count(*) FILTER (WHERE p.is_flagged = true) AS flagged_count,
                  COALESCE(AVG(p.composite_risk_score)::float8, 0.0) AS avg_risk_score
                FROM public.transactions t
                LEFT JOIN public.predictions p
                  ON p.transaction_id = t.id AND p.model_id = $3
                WHERE t.dataset_id = $1
                GROUP BY 1
                ORDER BY 1 ASC
                LIMIT 120
                """,
                target_ds,
                bucket_hours,
                active_model_id,
            )
        out = [
            {
                "bucket_start": r["bucket_start"].isoformat(),
                "tx_count": int(r["tx_count"]),
                "volume_usd": round(float(r["volume_usd"]), 2),
                "flagged_count": int(r["flagged_count"]),
                "avg_risk_score": round(float(r["avg_risk_score"]), 2),
            }
            for r in rows
        ]
        _analytics_ttl_cache[ckey] = (time.monotonic(), out)
        return out


async def get_risk_distribution(
    pool: asyncpg.Pool,
    dataset_id: UUID | None = None,
    user_id: UUID | None = None,
) -> dict[str, Any]:
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=user_id)
    if target_ds is None:
        return {"transaction_bins": [], "account_tiers": []}

    ckey = ("dist", str(target_ds))
    hit = _analytics_ttl_cache.get(ckey)
    if hit and (time.monotonic() - hit[0]) < _ANALYTICS_TTL_SEC:
        return hit[1]

    async with _key_lock(ckey):
        hit = _analytics_ttl_cache.get(ckey)
        if hit and (time.monotonic() - hit[0]) < _ANALYTICS_TTL_SEC:
            return hit[1]
        async with pool.acquire() as conn:
            active_model_id = await conn.fetchval(
                "SELECT id FROM public.ml_models WHERE is_active = true LIMIT 1"
            )
            bins_rows = await conn.fetch(
                """
                SELECT
                  CASE
                    WHEN p.composite_risk_score < 20 THEN '0-20 (Low Normal)'
                    WHEN p.composite_risk_score < 40 THEN '20-40 (Elevated Normal)'
                    WHEN p.composite_risk_score < 70 THEN '40-70 (Watchlist)'
                    WHEN p.composite_risk_score < 85 THEN '70-85 (High Risk)'
                    ELSE '85-100 (Critical)'
                  END AS band,
                  count(*) AS count
                FROM public.predictions p
                JOIN public.transactions t ON t.id = p.transaction_id
                WHERE t.dataset_id = $1 AND ($2::uuid IS NULL OR p.model_id = $2)
                GROUP BY 1
                ORDER BY min(p.composite_risk_score) ASC
                """,
                target_ds,
                active_model_id,
            )
            tier_rows = await conn.fetch(
                """
                SELECT risk_tier, count(*) AS count
                FROM public.accounts
                WHERE dataset_id = $1
                GROUP BY risk_tier
                """,
                target_ds,
            )

        res = {
            "transaction_bins": [{"band": r["band"], "count": int(r["count"])} for r in bins_rows],
            "account_tiers": [{"risk_tier": r["risk_tier"], "count": int(r["count"])} for r in tier_rows],
        }
        _analytics_ttl_cache[ckey] = (time.monotonic(), res)
        return res


async def get_clusters_analytics(
    pool: asyncpg.Pool,
    dataset_id: UUID | None = None,
    limit: int = 15,
    user_id: UUID | None = None,
) -> dict[str, Any]:
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=user_id)
    if target_ds is None:
        return {"dataset_id": None, "snapshots": [], "live_clusters": []}

    ckey = ("clusters", str(target_ds), limit)
    hit = _analytics_ttl_cache.get(ckey)
    if hit and (time.monotonic() - hit[0]) < _ANALYTICS_TTL_SEC:
        return hit[1]

    async with _key_lock(ckey):
        hit = _analytics_ttl_cache.get(ckey)
        if hit and (time.monotonic() - hit[0]) < _ANALYTICS_TTL_SEC:
            return hit[1]
        async with pool.acquire() as conn:
            snaps = await conn.fetch(
                """
                SELECT id, snapshot_ts, window_hours, node_count, edge_count, community_count, top_clusters
                FROM public.graph_snapshots
                WHERE dataset_id = $1
                ORDER BY snapshot_ts DESC
                LIMIT 5
                """,
                target_ds,
            )

        cache = await graph_engine.get_or_build(target_ds)
        live_clusters = graph_engine.get_clusters_summary(cache, limit=limit)
        parsed_snaps = []
        for s in snaps:
            d = dict(s)
            if isinstance(d["top_clusters"], str):
                d["top_clusters"] = json.loads(d["top_clusters"])
            parsed_snaps.append(d)

        result = {
            "dataset_id": str(target_ds),
            "node_count": cache.agg_graph.number_of_nodes(),
            "edge_count": cache.multi_graph.number_of_edges(),
            "community_count": len(set(cache.communities.values())) if cache.communities else 0,
            "snapshots": parsed_snaps,
            "live_clusters": live_clusters,
        }
        _analytics_ttl_cache[ckey] = (time.monotonic(), result)
        return result
