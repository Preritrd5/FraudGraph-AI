"""Normal-only One-Class SVM, Isolation Forest, and LOF training, tuning, and persistence."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import io
import json
import logging
from pathlib import Path
import time
import tracemalloc
from typing import Any
from uuid import UUID

import asyncpg
import joblib
import numpy as np
import pandas as pd
import pyarrow.parquet as pq
import sklearn
from sklearn.ensemble import IsolationForest
from sklearn.neighbors import LocalOutlierFactor
from sklearn.svm import OneClassSVM

from app.ml.evaluator import evaluate_predictions, select_validation_threshold
from app.ml.preprocessing import build_sklearn_preprocessor, select_stratified_normal_indices
from app.ml.registry import (
    DEFAULT_ARTIFACTS_DIR,
    TrainedModelBundle,
    serialize_bundle_to_disk,
    upload_model_to_supabase_storage,
)
from app.ml.schema import get_feature_columns
from app.ml.scorer import ScoreMappingConfig, decision_to_anomaly_score
from app.ml.xai_foundations import benchmark_kernel_shap, build_reference_statistics

logger = logging.getLogger(__name__)


def _build_estimator(algorithm: str, params: dict[str, Any], seed: int) -> Any:
    if algorithm == "one_class_svm":
        return OneClassSVM(
            kernel=str(params.get("kernel", "rbf")),
            nu=float(params.get("nu", 0.03)),
            gamma=params.get("gamma", "scale"),
            cache_size=500,
        )
    if algorithm == "isolation_forest":
        return IsolationForest(
            n_estimators=int(params.get("n_estimators", 200)),
            max_samples=params.get("max_samples", 256),
            contamination="auto",
            random_state=seed,
            n_jobs=-1,
        )
    if algorithm == "lof":
        return LocalOutlierFactor(
            n_neighbors=int(params.get("n_neighbors", 25)),
            metric=str(params.get("metric", "minkowski")),
            novelty=True,
            n_jobs=-1,
        )
    raise ValueError(f"Unsupported algorithm: {algorithm}")


def _candidate_hyperparams(algorithm: str, custom_params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    if custom_params:
        return [dict(custom_params)]
    if algorithm == "one_class_svm":
        return [
            {"kernel": "rbf", "nu": 0.01, "gamma": "scale"},
            {"kernel": "rbf", "nu": 0.03, "gamma": "scale"},
            {"kernel": "rbf", "nu": 0.05, "gamma": "scale"},
            {"kernel": "rbf", "nu": 0.03, "gamma": 0.05},
        ]
    if algorithm == "isolation_forest":
        return [
            {"n_estimators": 150, "max_samples": 256},
            {"n_estimators": 250, "max_samples": 512},
        ]
    if algorithm == "lof":
        return [
            {"n_neighbors": 20, "metric": "minkowski"},
            {"n_neighbors": 35, "metric": "minkowski"},
        ]
    raise ValueError(f"Unsupported algorithm: {algorithm}")


def _chunked_decision_scores(
    preprocessor: Any,
    estimator: Any,
    df_features: pd.DataFrame,
    ordered_cols: list[str],
    chunk_size: int = 50_000,
    measure_latency: bool = True,
) -> tuple[np.ndarray, float, float]:
    """Score arbitrary-size DataFrame in memory-safe chunks and measure per-tx latency."""
    n = len(df_features)
    scores = np.empty(n, dtype=np.float64)
    batch_latencies_ms: list[float] = []

    for start in range(0, n, chunk_size):
        end = min(start + chunk_size, n)
        sub = df_features.iloc[start:end][ordered_cols]
        t0 = time.perf_counter()
        X_t = preprocessor.transform(sub)
        dec = estimator.decision_function(X_t)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        scores[start:end] = decision_to_anomaly_score(dec)
        batch_latencies_ms.append(elapsed_ms / max(1, end - start))

    # Measure genuine single-transaction inference latency over 200 samples
    if measure_latency and n > 0:
        probe_n = min(200, n)
        single_latencies: list[float] = []
        for i in range(probe_n):
            row_df = df_features.iloc[i : i + 1][ordered_cols]
            t0 = time.perf_counter()
            X_one = preprocessor.transform(row_df)
            _ = estimator.decision_function(X_one)
            single_latencies.append((time.perf_counter() - t0) * 1000.0)
        p50_ms = float(np.percentile(single_latencies, 50))
        p95_ms = float(np.percentile(single_latencies, 95))
    else:
        p50_ms = float(np.median(batch_latencies_ms)) if batch_latencies_ms else 0.0
        p95_ms = float(np.max(batch_latencies_ms)) if batch_latencies_ms else 0.0
    return scores, round(p50_ms, 4), round(p95_ms, 4)


def _compute_unseen_typology_metrics(
    test_df: pd.DataFrame,
    test_scores: np.ndarray,
    threshold: float,
    p50_ms: float,
    p95_ms: float,
) -> dict[str, Any]:
    """Evaluate detector recall & precision on unseen laundering typologies in held-out Test."""
    y_test = test_df["is_laundering"].to_numpy(dtype=int)
    typ_series = test_df["typology"].fillna("NONE").astype(str).to_numpy()
    overall = evaluate_predictions(
        y_true=y_test,
        anomaly_scores=test_scores,
        threshold=threshold,
        meta_df=test_df[["payment_format", "payment_currency"]],
        inference_p50_ms=p50_ms,
        inference_p95_ms=p95_ms,
    )

    typology_breakdown: dict[str, dict[str, Any]] = {}
    for typ in sorted(set(typ_series)):
        if typ in ("NONE", "None", "nan"):
            continue
        mask = typ_series == typ
        cnt = int(mask.sum())
        if cnt == 0:
            continue
        hits = int((test_scores[mask] >= threshold).sum())
        typology_breakdown[typ] = {
            "count": cnt,
            "detected": hits,
            "recall": round(hits / cnt, 5),
            "mean_anomaly_score": round(float(np.mean(test_scores[mask])), 5),
            "p90_anomaly_score": round(float(np.percentile(test_scores[mask], 90)), 5),
        }

    overall["fp_slice_analysis"]["typology_breakdown"] = typology_breakdown
    return overall


def run_ocsvm_scalability_benchmark(
    parquet_path: Path,
    sample_sizes: tuple[int, ...] = (5_000, 10_000, 25_000, 50_000),
    feature_tier: str = "tier3_graph",
    random_seed: int = 42,
) -> list[dict[str, Any]]:
    """Measure genuine OneClassSVM fit runtime, peak memory, artifact size, and validation AP."""
    num_cols, cat_cols = get_feature_columns(feature_tier)
    ordered_cols = num_cols + cat_cols
    read_cols = list(set(ordered_cols + ["split", "is_laundering", "payment_format", "payment_currency"]))
    df = pq.read_table(parquet_path, columns=read_cols).to_pandas()

    train_df = df[df["split"] == "train"].reset_index(drop=True)
    val_df = df[df["split"] == "validation"].reset_index(drop=True)
    y_val = val_df["is_laundering"].to_numpy(dtype=int)

    results: list[dict[str, Any]] = []
    for n_samples in sample_sizes:
        idx = select_stratified_normal_indices(train_df, n_samples, random_seed)
        train_sub = train_df.iloc[idx][ordered_cols]

        prep = build_sklearn_preprocessor(feature_tier)
        est = OneClassSVM(kernel="rbf", nu=0.03, gamma="scale", cache_size=500)

        tracemalloc.start()
        t0 = time.perf_counter()
        X_train = prep.fit_transform(train_sub)
        est.fit(X_train)
        fit_sec = time.perf_counter() - t0
        _, peak_bytes = tracemalloc.get_traced_memory()
        tracemalloc.stop()

        val_scores, p50_ms, p95_ms = _chunked_decision_scores(prep, est, val_df, ordered_cols)
        tau, _ = select_validation_threshold(y_val, val_scores)
        eval_val = evaluate_predictions(y_val, val_scores, tau, None, p50_ms, p95_ms)

        buf = io.BytesIO()
        joblib.dump({"prep": prep, "est": est}, buf, compress=3)
        artifact_bytes = buf.tell()

        results.append(
            {
                "sample_size": int(len(idx)),
                "feature_tier": feature_tier,
                "fit_runtime_sec": round(fit_sec, 3),
                "peak_memory_mib": round(peak_bytes / (1024 * 1024), 2),
                "n_support_vectors": int(len(est.support_)),
                "artifact_size_bytes": int(artifact_bytes),
                "val_average_precision": eval_val["average_precision"],
                "val_f1": eval_val["f1_score"],
                "val_precision": eval_val["precision_score"],
                "val_recall": eval_val["recall_score"],
                "single_tx_p50_ms": p50_ms,
                "single_tx_p95_ms": p95_ms,
            }
        )
        logger.info("OCSVM benchmark n=%d -> fit=%.2fs, sv=%d, val_ap=%.5f", len(idx), fit_sec, len(est.support_), eval_val["average_precision"])

    return results


@dataclass
class ExperimentOutput:
    experiment_id: UUID
    model_id: UUID
    version_tag: str
    algorithm: str
    feature_tier: str
    best_hyperparameters: dict[str, Any]
    train_runtime_sec: float
    validation_metrics: dict[str, Any]
    test_metrics: dict[str, Any]
    unseen_typology_metrics: dict[str, Any]
    shap_benchmark: dict[str, Any]
    storage_path: str
    sha256_digest: str
    artifact_bytes: int


async def run_and_persist_experiment(
    pool: asyncpg.Pool,
    *,
    dataset_id: UUID,
    owner_id: UUID,
    parquet_path: Path,
    manifest_path: Path,
    name: str,
    algorithm: str,
    feature_tier: str,
    normal_sample_limit: int = 25_000,
    random_seed: int = 42,
    hyperparameters: dict[str, Any] | None = None,
    activate: bool = False,
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    existing_experiment_id: UUID | None = None,
) -> ExperimentOutput:
    """Train, tune on Validation, evaluate once on Test + Typologies, and persist to Supabase."""
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    audit = manifest["audit"]
    fx_table: dict[str, float] = audit["fx_table"]
    median_hist_usd = float(audit.get("median_hist_usd", 2300.0))
    median_interarrival = float(audit.get("median_interarrival_secs", 3600.0))

    num_cols, cat_cols = get_feature_columns(feature_tier)
    ordered_cols = num_cols + cat_cols
    read_cols = list(
        set(ordered_cols + ["split", "is_laundering", "payment_format", "payment_currency", "typology"])
    )

    async with pool.acquire() as conn:
        if existing_experiment_id is None:
            exp_id = await conn.fetchval(
                """
                INSERT INTO public.ml_experiments (
                  dataset_id, created_by, name, algorithm, feature_tier,
                  random_seed, normal_sample_limit, hyperparameters, status,
                  progress_pct, started_at
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'running', 10, now())
                RETURNING id
                """,
                dataset_id,
                owner_id,
                name,
                algorithm,
                feature_tier,
                random_seed,
                normal_sample_limit,
                json.dumps(hyperparameters or {}),
            )
        else:
            exp_id = existing_experiment_id
            await conn.execute(
                """
                UPDATE public.ml_experiments
                SET status = 'running', progress_pct = 10, started_at = now(), error_message = NULL
                WHERE id = $1
                """,
                exp_id,
            )

    try:
        df = pq.read_table(parquet_path, columns=read_cols).to_pandas()
        train_df = df[df["split"] == "train"].reset_index(drop=True)
        val_df = df[df["split"] == "validation"].reset_index(drop=True)
        test_df = df[df["split"] == "test"].reset_index(drop=True)

        train_idx = select_stratified_normal_indices(train_df, normal_sample_limit, random_seed)
        train_normal_sub = train_df.iloc[train_idx].reset_index(drop=True)
        train_X_df = train_normal_sub[ordered_cols]

        y_val = val_df["is_laundering"].to_numpy(dtype=int)
        y_test = test_df["is_laundering"].to_numpy(dtype=int)

        # Tune strictly against Validation split (stratified Val tuning window if > 200k rows)
        if len(val_df) > 200_000:
            val_pos_idx = np.flatnonzero(y_val == 1)
            val_neg_idx = np.flatnonzero(y_val == 0)
            neg_take = max(1, 200_000 - len(val_pos_idx))
            step = max(1, len(val_neg_idx) // neg_take)
            tune_idx = np.sort(np.concatenate([val_pos_idx, val_neg_idx[::step][:neg_take]]))
            val_tune_df = val_df.iloc[tune_idx].reset_index(drop=True)
            y_val_tune = y_val[tune_idx]
        else:
            val_tune_df = val_df
            y_val_tune = y_val

        candidates = _candidate_hyperparams(algorithm, hyperparameters)
        best_score = -1.0
        best_tuple: tuple[Any, Any, dict[str, Any], float] | None = None

        t_train_start = time.perf_counter()
        for idx_cand, cand in enumerate(candidates):
            prep = build_sklearn_preprocessor(feature_tier)
            X_train = prep.fit_transform(train_X_df)
            est = _build_estimator(algorithm, cand, random_seed)
            t_fit0 = time.perf_counter()
            est.fit(X_train)
            fit_sec = time.perf_counter() - t_fit0

            tune_scores, _, _ = _chunked_decision_scores(
                prep, est, val_tune_df, ordered_cols, measure_latency=False
            )
            _, tau_meta = select_validation_threshold(y_val_tune, tune_scores)
            val_ap = float(tau_meta.get("val_ap", 0.0))
            if val_ap > best_score:
                best_score = val_ap
                best_tuple = (prep, est, cand, fit_sec)

            async with pool.acquire() as conn:
                pct = min(65, 20 + int((idx_cand + 1) / max(1, len(candidates)) * 45))
                await conn.execute("UPDATE public.ml_experiments SET progress_pct = $2 WHERE id = $1", exp_id, pct)

        assert best_tuple is not None
        best_prep, best_est, best_params, fit_sec = best_tuple
        best_val_scores, p50_val_ms, p95_val_ms = _chunked_decision_scores(
            best_prep, best_est, val_df, ordered_cols
        )
        tau, _ = select_validation_threshold(y_val, best_val_scores)
        total_train_sec = round(time.perf_counter() - t_train_start, 3)

        val_metrics = evaluate_predictions(
            y_true=y_val,
            anomaly_scores=best_val_scores,
            threshold=tau,
            meta_df=val_df[["payment_format", "payment_currency"]],
            inference_p50_ms=p50_val_ms,
            inference_p95_ms=p95_val_ms,
        )

        # Evaluate winning configuration ONCE on untouched held-out Test partition
        test_scores, p50_test_ms, p95_test_ms = _chunked_decision_scores(
            best_prep, best_est, test_df, ordered_cols
        )
        test_metrics = evaluate_predictions(
            y_true=y_test,
            anomaly_scores=test_scores,
            threshold=tau,
            meta_df=test_df[["payment_format", "payment_currency"]],
            inference_p50_ms=p50_test_ms,
            inference_p95_ms=p95_test_ms,
        )

        unseen_metrics = _compute_unseen_typology_metrics(
            test_df=test_df,
            test_scores=test_scores,
            threshold=tau,
            p50_ms=p50_test_ms,
            p95_ms=p95_test_ms,
        )

        # Validation distribution mapping strictly from Validation normal scores
        val_normal_scores = best_val_scores[y_val == 0]
        p50_norm = float(np.percentile(val_normal_scores, 50))
        p99_norm = float(np.percentile(val_normal_scores, 99))
        score_cfg = ScoreMappingConfig(
            threshold_anomaly=float(tau),
            val_p50_anomaly=p50_norm,
            val_p99_anomaly=p99_norm,
            boundary_epsilon=max(0.02, float(abs(p99_norm - p50_norm) * 0.04)),
        )

        # Normal baseline stats for statistical XAI & KernelSHAP benchmark
        ref_stats = build_reference_statistics(train_X_df, num_cols, cat_cols)
        X_train_t = best_prep.transform(train_X_df.iloc[: min(200, len(train_X_df))])
        X_val_t = best_prep.transform(val_df.iloc[: min(20, len(val_df))][ordered_cols])
        try:
            transformed_names = list(best_prep.get_feature_names_out())
        except Exception:
            transformed_names = [f"f_{i}" for i in range(X_train_t.shape[1])]

        shap_bench = benchmark_kernel_shap(
            estimator=best_est,
            X_train_transformed=X_train_t,
            X_eval_transformed=X_val_t,
            feature_names=transformed_names,
            background_size=25,
            eval_samples=10,
        )

        # Build & persist verified .joblib bundle
        ts_tag = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
        version_tag = f"{algorithm}-{feature_tier}-n{len(train_idx)}-{ts_tag}"
        bundle = TrainedModelBundle(
            version_tag=version_tag,
            algorithm=algorithm,
            feature_tier=feature_tier,
            preprocessor=best_prep,
            estimator=best_est,
            numeric_cols=num_cols,
            categorical_cols=cat_cols,
            fx_table=fx_table,
            median_hist_usd=median_hist_usd,
            median_interarrival_secs=median_interarrival,
            reference_stats=ref_stats,
            score_config=score_cfg,
            sklearn_version=sklearn.__version__,
        )

        local_artifact = artifacts_dir / f"{version_tag}.joblib"
        sha256_hex, artifact_bytes = serialize_bundle_to_disk(bundle, local_artifact)
        storage_path = f"shared/{version_tag}.joblib"
        upload_model_to_supabase_storage(local_artifact, storage_path)

        async with pool.acquire() as conn:
            async with conn.transaction():
                if activate:
                    await conn.execute("UPDATE public.ml_models SET is_active = false WHERE is_active = true")

                model_id = await conn.fetchval(
                    """
                    INSERT INTO public.ml_models (
                      experiment_id, version_tag, storage_path, sha256_digest,
                      sklearn_version, feature_schema, fx_table,
                      decision_threshold, boundary_epsilon, has_val_calibrator, is_active
                    )
                    VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, false, $10)
                    RETURNING id
                    """,
                    exp_id,
                    version_tag,
                    storage_path,
                    sha256_hex,
                    sklearn.__version__,
                    json.dumps(
                        {
                            "feature_tier": feature_tier,
                            "numeric_cols": num_cols,
                            "categorical_cols": cat_cols,
                            "score_config": {
                                "threshold_anomaly": score_cfg.threshold_anomaly,
                                "val_p50_anomaly": score_cfg.val_p50_anomaly,
                                "val_p99_anomaly": score_cfg.val_p99_anomaly,
                                "boundary_epsilon": score_cfg.boundary_epsilon,
                            },
                            "fit_runtime_sec": round(fit_sec, 3),
                            "artifact_bytes": artifact_bytes,
                            "median_hist_usd": median_hist_usd,
                            "median_interarrival_secs": median_interarrival,
                        }
                    ),
                    json.dumps(fx_table),
                    float(tau),
                    float(score_cfg.boundary_epsilon),
                    bool(activate),
                )

                for split_name, metrics in (
                    ("validation", val_metrics),
                    ("test", test_metrics),
                    ("unseen_typology", unseen_metrics),
                ):
                    fp_slice_payload = dict(metrics["fp_slice_analysis"])
                    fp_slice_payload["supplementary_roc_auc"] = metrics.get("supplementary_roc_auc")
                    await conn.execute(
                        """
                        INSERT INTO public.ml_evaluations (
                          model_id, split_name, precision_score, recall_score, f1_score,
                          average_precision, fpr, precision_at_k, confusion_matrix,
                          pr_curve_points, fp_slice_analysis, inference_p50_ms,
                          inference_p95_ms, shap_benchmark
                        )
                        VALUES (
                          $1, $2, $3, $4, $5,
                          $6, $7, $8::jsonb, $9::jsonb,
                          $10::jsonb, $11::jsonb, $12,
                          $13, $14::jsonb
                        )
                        ON CONFLICT (model_id, split_name) DO UPDATE SET
                          precision_score = EXCLUDED.precision_score,
                          recall_score = EXCLUDED.recall_score,
                          f1_score = EXCLUDED.f1_score,
                          average_precision = EXCLUDED.average_precision,
                          fpr = EXCLUDED.fpr,
                          precision_at_k = EXCLUDED.precision_at_k,
                          confusion_matrix = EXCLUDED.confusion_matrix,
                          pr_curve_points = EXCLUDED.pr_curve_points,
                          fp_slice_analysis = EXCLUDED.fp_slice_analysis,
                          inference_p50_ms = EXCLUDED.inference_p50_ms,
                          inference_p95_ms = EXCLUDED.inference_p95_ms,
                          shap_benchmark = EXCLUDED.shap_benchmark
                        """,
                        model_id,
                        split_name,
                        metrics["precision_score"],
                        metrics["recall_score"],
                        metrics["f1_score"],
                        metrics["average_precision"],
                        metrics["fpr"],
                        json.dumps(metrics["precision_at_k"]),
                        json.dumps(metrics["confusion_matrix"]),
                        json.dumps(metrics["pr_curve_points"]),
                        json.dumps(fp_slice_payload),
                        metrics["inference_p50_ms"],
                        metrics["inference_p95_ms"],
                        json.dumps(shap_bench) if split_name == "test" else None,
                    )

                await conn.execute(
                    """
                    UPDATE public.ml_experiments
                    SET hyperparameters = $2::jsonb, status = 'completed',
                        progress_pct = 100, train_runtime_sec = $3, completed_at = now()
                    WHERE id = $1
                    """,
                    exp_id,
                    json.dumps(best_params),
                    total_train_sec,
                )

        return ExperimentOutput(
            experiment_id=exp_id,
            model_id=model_id,
            version_tag=version_tag,
            algorithm=algorithm,
            feature_tier=feature_tier,
            best_hyperparameters=best_params,
            train_runtime_sec=total_train_sec,
            validation_metrics=val_metrics,
            test_metrics=test_metrics,
            unseen_typology_metrics=unseen_metrics,
            shap_benchmark=shap_bench,
            storage_path=storage_path,
            sha256_digest=sha256_hex,
            artifact_bytes=artifact_bytes,
        )
    except Exception as exc:
        try:
            async with pool.acquire() as conn:
                await conn.execute(
                    """
                    UPDATE public.ml_experiments
                    SET status = 'failed', error_message = $2, completed_at = now()
                    WHERE id = $1
                    """,
                    exp_id,
                    f"{type(exc).__name__}: {str(exc)[:300]}",
                )
        except Exception:
            logger.warning("Failed to record failed status for experiment %s", exp_id)
        raise
