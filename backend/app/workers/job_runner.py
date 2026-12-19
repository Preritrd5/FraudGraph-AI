"""Asynchronous background job runner synchronized with Supabase background_jobs."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any
from uuid import UUID

import asyncpg

from app.graph.engine import graph_engine
from app.ml.trainer import run_and_persist_experiment

logger = logging.getLogger(__name__)

DEFAULT_PARQUET = Path(__file__).resolve().parents[3] / "data" / "processed" / "hi_small_features.parquet"
DEFAULT_MANIFEST = Path(__file__).resolve().parents[3] / "data" / "processed" / "hi_small_manifest.json"


async def execute_ml_training_job(
    pool: asyncpg.Pool,
    job_id: UUID,
    owner_id: UUID,
    dataset_id: UUID,
    experiment_id: UUID,
    payload: dict[str, Any],
) -> None:
    """Execute a queued ML training experiment cleanly in the background."""
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE public.background_jobs SET status = 'running', progress_pct = 10, started_at = now() WHERE id = $1",
            job_id,
        )

    try:
        out = await run_and_persist_experiment(
            pool=pool,
            dataset_id=dataset_id,
            owner_id=owner_id,
            parquet_path=DEFAULT_PARQUET,
            manifest_path=DEFAULT_MANIFEST,
            name=str(payload["name"]),
            algorithm=str(payload["algorithm"]),
            feature_tier=str(payload["feature_tier"]),
            normal_sample_limit=int(payload.get("normal_sample_limit", 10_000)),
            random_seed=int(payload.get("random_seed", 42)),
            hyperparameters=payload.get("hyperparameters") or None,
            activate=bool(payload.get("activate", False)),
            existing_experiment_id=experiment_id,
        )
        async with pool.acquire() as conn:
            await conn.execute(
                """
                UPDATE public.background_jobs
                SET status = 'completed',
                    progress_pct = 100,
                    result_summary = $2::jsonb,
                    completed_at = now()
                WHERE id = $1
                """,
                job_id,
                json.dumps(
                    {
                        "experiment_id": str(out.experiment_id),
                        "model_id": str(out.model_id),
                        "version_tag": out.version_tag,
                        "test_average_precision": out.test_metrics["average_precision"],
                        "test_f1": out.test_metrics["f1_score"],
                    }
                ),
            )
    except Exception as exc:
        logger.exception("Background ML job %s failed", job_id)
        async with pool.acquire() as conn:
            await conn.execute(
                """
                UPDATE public.background_jobs
                SET status = 'failed',
                    error_message = $2,
                    completed_at = now()
                WHERE id = $1
                """,
                job_id,
                f"{type(exc).__name__}: {str(exc)[:300]}",
            )


async def execute_graph_snapshot_job(
    pool: asyncpg.Pool,
    job_id: UUID,
    dataset_id: UUID,
) -> None:
    """Rebuild NetworkX graph cache and materialize a fresh graph_snapshots row."""
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE public.background_jobs SET status = 'running', progress_pct = 15, started_at = now() WHERE id = $1",
            job_id,
        )
    try:
        graph_engine.invalidate(dataset_id)
        cache = await graph_engine.get_or_build(dataset_id)
        clusters = graph_engine.get_clusters_summary(cache, limit=15)
        n_nodes = cache.agg_graph.number_of_nodes()
        n_edges = cache.multi_graph.number_of_edges()
        n_comms = len(set(cache.communities.values())) if cache.communities else 0

        async with pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO public.graph_snapshots (
                  dataset_id, snapshot_ts, window_hours, node_count, edge_count,
                  community_count, top_clusters
                )
                VALUES ($1, now(), 720, $2, $3, $4, $5::jsonb)
                """,
                dataset_id,
                n_nodes,
                n_edges,
                n_comms,
                json.dumps(clusters),
            )
            await conn.execute(
                """
                UPDATE public.background_jobs
                SET status = 'completed',
                    progress_pct = 100,
                    result_summary = $2::jsonb,
                    completed_at = now()
                WHERE id = $1
                """,
                job_id,
                json.dumps({"node_count": n_nodes, "edge_count": n_edges, "community_count": n_comms}),
            )
    except Exception as exc:
        logger.exception("Graph snapshot job %s failed", job_id)
        async with pool.acquire() as conn:
            await conn.execute(
                "UPDATE public.background_jobs SET status = 'failed', error_message = $2, completed_at = now() WHERE id = $1",
                job_id,
                f"{type(exc).__name__}: {str(exc)[:300]}",
            )


async def execute_shap_explanation_job(
    pool: asyncpg.Pool,
    job_id: UUID,
    requester_id: UUID,
    transaction_id: UUID,
    force_regenerate: bool = False,
) -> None:
    """Execute on-demand KernelSHAP + three-layer explanation cleanly via background_jobs."""
    from app.services.explanation_service import get_or_generate_prediction_explanation

    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE public.background_jobs SET status = 'running', progress_pct = 20, started_at = now() WHERE id = $1",
            job_id,
        )
    try:
        expl = await get_or_generate_prediction_explanation(
            pool,
            transaction_id=transaction_id,
            requester_id=requester_id,
            include_shap=True,
            force_regenerate=force_regenerate,
        )
        async with pool.acquire() as conn:
            await conn.execute(
                """
                UPDATE public.background_jobs
                SET status = 'completed',
                    progress_pct = 100,
                    result_summary = $2::jsonb,
                    completed_at = now()
                WHERE id = $1
                """,
                job_id,
                json.dumps(
                    {
                        "explanation_id": expl["explanation_id"],
                        "transaction_id": str(transaction_id),
                        "methodology": expl["methodology"],
                        "computation_runtime_ms": expl["computation_runtime_ms"],
                        "shap_available": bool((expl.get("shap_evidence") or {}).get("available")),
                    }
                ),
            )
    except Exception as exc:
        logger.exception("SHAP explanation job %s failed", job_id)
        async with pool.acquire() as conn:
            await conn.execute(
                "UPDATE public.background_jobs SET status = 'failed', error_message = $2, completed_at = now() WHERE id = $1",
                job_id,
                f"{type(exc).__name__}: {str(exc)[:300]}",
            )
