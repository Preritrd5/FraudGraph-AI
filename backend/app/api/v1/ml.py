"""Machine Learning Laboratory API endpoints (Experiments, Models, Evaluations, Comparisons)."""

import json
from typing import Any
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status

from app.db.postgres import db_manager
from app.ml.registry import model_registry
from app.schemas.phase5 import MlExperimentCreateRequest
from app.security.auth import AuthenticatedUser, get_current_user
from app.security.rate_limit import write_rate_limiter
from app.services.analytics_service import invalidate_analytics_cache, resolve_target_dataset_id
from app.services.audit import record_audit_event
from app.workers.job_runner import execute_ml_training_job

router = APIRouter(prefix="/ml", tags=["ML Laboratory"])


def _require_pool():
    if db_manager.pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection pool is unavailable.",
        )
    return db_manager.pool


def _parse_json(val: Any) -> Any:
    if isinstance(val, str):
        return json.loads(val)
    return val


@router.get("/experiments")
async def list_experiments(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    offset = (page - 1) * page_size
    async with pool.acquire() as conn:
        total = await conn.fetchval(
            """
            SELECT count(*)
            FROM public.ml_experiments e
            JOIN public.datasets d ON d.id = e.dataset_id
            WHERE d.is_shared = true OR e.created_by = $1
            """,
            current_user.user_id,
        )
        rows = await conn.fetch(
            """
            SELECT e.id, e.dataset_id, e.name, e.algorithm, e.feature_tier, e.random_seed,
                   e.normal_sample_limit, e.hyperparameters, e.status, e.progress_pct,
                   e.train_runtime_sec, e.error_message, e.started_at, e.completed_at, e.created_at,
                   m.id AS model_id, m.version_tag, m.is_active AS model_is_active,
                   ev_t.precision_score::float8 AS test_precision,
                   ev_t.recall_score::float8 AS test_recall,
                   ev_t.f1_score::float8 AS test_f1,
                   ev_t.average_precision::float8 AS test_average_precision,
                   ev_t.fpr::float8 AS test_fpr
            FROM public.ml_experiments e
            JOIN public.datasets d ON d.id = e.dataset_id
            LEFT JOIN public.ml_models m ON m.experiment_id = e.id
            LEFT JOIN public.ml_evaluations ev_t ON ev_t.model_id = m.id AND ev_t.split_name = 'test'
            WHERE d.is_shared = true OR e.created_by = $1
            ORDER BY e.created_at DESC
            LIMIT $2 OFFSET $3
            """,
            current_user.user_id,
            page_size,
            offset,
        )
    items = []
    for r in rows:
        d = dict(r)
        d["hyperparameters"] = _parse_json(d["hyperparameters"])
        items.append(d)
    return {
        "items": items,
        "total": int(total),
        "page": page,
        "page_size": page_size,
        "has_next": (offset + len(items)) < int(total),
    }


@router.get("/experiments/compare")
async def compare_experiments(
    dataset_id: UUID | None = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    target_ds = await resolve_target_dataset_id(pool, dataset_id, user_id=current_user.user_id)
    if dataset_id is not None and target_ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    if target_ds is None:
        return {"dataset_id": None, "models": []}

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT e.id AS experiment_id, e.name, e.algorithm, e.feature_tier,
                   e.normal_sample_limit, e.hyperparameters, e.train_runtime_sec,
                   m.id AS model_id, m.version_tag, m.is_active, m.decision_threshold,
                   m.feature_schema,
                   ev.split_name,
                   ev.precision_score::float8, ev.recall_score::float8, ev.f1_score::float8,
                   ev.average_precision::float8, ev.fpr::float8,
                   ev.precision_at_k, ev.confusion_matrix, ev.fp_slice_analysis,
                   ev.inference_p50_ms, ev.inference_p95_ms
            FROM public.ml_experiments e
            JOIN public.ml_models m ON m.experiment_id = e.id
            JOIN public.ml_evaluations ev ON ev.model_id = m.id
            JOIN public.datasets d ON d.id = e.dataset_id
            WHERE e.dataset_id = $1 AND e.status = 'completed'
              AND (d.is_shared = true OR e.created_by = $2)
            ORDER BY e.created_at ASC, ev.split_name ASC
            """,
            target_ds,
            current_user.user_id,
        )

    grouped: dict[UUID, dict[str, Any]] = {}
    for r in rows:
        mid = r["model_id"]
        entry = grouped.get(mid)
        if entry is None:
            fs = _parse_json(r["feature_schema"])
            entry = {
                "experiment_id": r["experiment_id"],
                "model_id": mid,
                "name": r["name"],
                "version_tag": r["version_tag"],
                "algorithm": r["algorithm"],
                "feature_tier": r["feature_tier"],
                "normal_sample_limit": r["normal_sample_limit"],
                "hyperparameters": _parse_json(r["hyperparameters"]),
                "train_runtime_sec": r["train_runtime_sec"],
                "decision_threshold": r["decision_threshold"],
                "is_active": r["is_active"],
                "artifact_bytes": fs.get("artifact_bytes"),
                "evaluations": {},
            }
            grouped[mid] = entry

        fp_slice = _parse_json(r["fp_slice_analysis"])
        entry["evaluations"][r["split_name"]] = {
            "precision_score": r["precision_score"],
            "recall_score": r["recall_score"],
            "f1_score": r["f1_score"],
            "average_precision": r["average_precision"],
            "fpr": r["fpr"],
            "supplementary_roc_auc": fp_slice.get("supplementary_roc_auc"),
            "precision_at_k": _parse_json(r["precision_at_k"]),
            "confusion_matrix": _parse_json(r["confusion_matrix"]),
            "inference_p50_ms": r["inference_p50_ms"],
            "inference_p95_ms": r["inference_p95_ms"],
            "typology_breakdown": fp_slice.get("typology_breakdown"),
        }

    return {"dataset_id": str(target_ds), "models": list(grouped.values())}


@router.post(
    "/experiments",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(write_rate_limiter)],
)
async def launch_experiment(
    payload: MlExperimentCreateRequest,
    background_tasks: BackgroundTasks,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    target_ds = await resolve_target_dataset_id(pool, payload.dataset_id, user_id=current_user.user_id)
    if target_ds is None:
        raise HTTPException(status_code=404, detail="No active dataset available.")

    async with pool.acquire() as conn:
        ds = await conn.fetchrow(
            "SELECT id FROM public.datasets WHERE id = $1 AND (is_shared = true OR uploaded_by = $2)",
            target_ds,
            current_user.user_id,
        )
        if ds is None:
            raise HTTPException(status_code=403, detail="Unauthorized dataset access.")

        exp_id = await conn.fetchval(
            """
            INSERT INTO public.ml_experiments (
              dataset_id, created_by, name, algorithm, feature_tier,
              random_seed, normal_sample_limit, hyperparameters, status, progress_pct
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'queued', 0)
            RETURNING id
            """,
            target_ds,
            current_user.user_id,
            payload.name.strip(),
            payload.algorithm,
            payload.feature_tier,
            payload.random_seed,
            payload.normal_sample_limit,
            json.dumps(payload.hyperparameters),
        )
        job_id = await conn.fetchval(
            """
            INSERT INTO public.background_jobs (owner_id, dataset_id, job_type, status, progress_pct, payload)
            VALUES ($1, $2, 'ml_training', 'queued', 0, $3::jsonb)
            RETURNING id
            """,
            current_user.user_id,
            target_ds,
            json.dumps(
                {
                    "experiment_id": str(exp_id),
                    "name": payload.name.strip(),
                    "algorithm": payload.algorithm,
                    "feature_tier": payload.feature_tier,
                }
            ),
        )

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="ml_experiment",
        entity_id=str(exp_id),
        action="ml_experiment_queued",
        metadata={"algorithm": payload.algorithm, "feature_tier": payload.feature_tier},
    )

    background_tasks.add_task(
        execute_ml_training_job,
        pool,
        job_id,
        current_user.user_id,
        target_ds,
        exp_id,
        payload.model_dump(),
    )
    return {
        "experiment_id": str(exp_id),
        "job_id": str(job_id),
        "status": "queued",
    }


@router.get("/models")
async def list_models(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[dict[str, Any]]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT m.id, m.experiment_id, m.version_tag, m.storage_path, m.sha256_digest,
                   m.sklearn_version, m.decision_threshold, m.boundary_epsilon, m.is_active, m.created_at,
                   e.algorithm, e.feature_tier, e.normal_sample_limit, e.train_runtime_sec
            FROM public.ml_models m
            JOIN public.ml_experiments e ON e.id = m.experiment_id
            JOIN public.datasets d ON d.id = e.dataset_id
            WHERE d.is_shared = true OR e.created_by = $1
            ORDER BY m.is_active DESC, m.created_at DESC
            """,
            current_user.user_id,
        )
    return [dict(r) for r in rows]


@router.get("/models/{model_id}/evaluations")
async def get_model_evaluations(
    model_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        model = await conn.fetchrow(
            """
            SELECT m.id, m.version_tag, m.decision_threshold, m.boundary_epsilon, m.is_active,
                   e.algorithm, e.feature_tier, e.hyperparameters, e.normal_sample_limit, e.train_runtime_sec
            FROM public.ml_models m
            JOIN public.ml_experiments e ON e.id = m.experiment_id
            JOIN public.datasets d ON d.id = e.dataset_id
            WHERE m.id = $1 AND (d.is_shared = true OR e.created_by = $2)
            """,
            model_id,
            current_user.user_id,
        )
        if model is None:
            raise HTTPException(status_code=404, detail="Model not found.")
        eval_rows = await conn.fetch(
            """
            SELECT split_name, precision_score::float8, recall_score::float8, f1_score::float8,
                   average_precision::float8, fpr::float8, precision_at_k, confusion_matrix,
                   pr_curve_points, fp_slice_analysis, inference_p50_ms, inference_p95_ms, shap_benchmark
            FROM public.ml_evaluations
            WHERE model_id = $1
            ORDER BY split_name ASC
            """,
            model_id,
        )

    m_dict = dict(model)
    m_dict["hyperparameters"] = _parse_json(m_dict["hyperparameters"])
    splits = {}
    for er in eval_rows:
        d = dict(er)
        for jf in ("precision_at_k", "confusion_matrix", "pr_curve_points", "fp_slice_analysis", "shap_benchmark"):
            d[jf] = _parse_json(d[jf])
        splits[d["split_name"]] = d
    return {"model": m_dict, "evaluations": splits}


@router.post("/models/{model_id}/activate", dependencies=[Depends(write_rate_limiter)])
async def activate_model(
    model_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    pool = _require_pool()
    async with pool.acquire() as conn:
        allowed = await conn.fetchval(
            """
            SELECT m.id FROM public.ml_models m
            JOIN public.ml_experiments e ON e.id = m.experiment_id
            JOIN public.datasets d ON d.id = e.dataset_id
            WHERE m.id = $1 AND (d.is_shared = true OR e.created_by = $2)
            """,
            model_id,
            current_user.user_id,
        )
        if allowed is None:
            raise HTTPException(status_code=404, detail="Model not found or unauthorized.")

    bundle = await model_registry.load_model_by_id(pool, model_id=model_id)
    if bundle is None:
        raise HTTPException(status_code=500, detail="Verified model bundle could not be loaded.")

    async with pool.acquire() as conn:
        async with conn.transaction():
            await conn.execute("UPDATE public.ml_models SET is_active = false WHERE is_active = true")
            await conn.execute("UPDATE public.ml_models SET is_active = true WHERE id = $1", model_id)
    model_registry.set_active(bundle)
    invalidate_analytics_cache()

    await record_audit_event(
        actor_id=current_user.user_id,
        entity_type="ml_model",
        entity_id=str(model_id),
        action="model_activated",
        metadata={"version_tag": bundle.version_tag},
    )
    return {"activated": True, "model_id": str(model_id), "version_tag": bundle.version_tag}
