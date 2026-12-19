"""End-to-end Phase 5 reproducible ML benchmark, Parquet build, and Supabase slice ingestion."""

from __future__ import annotations

import asyncio
import gc
import json
import logging
from pathlib import Path
import secrets
import sys
from uuid import UUID

import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.config import get_settings
from app.db.postgres import db_manager
from app.graph.engine import graph_engine
from app.ml.ingestion import (
    build_feature_parquet_from_csv,
    ingest_operational_slice_to_supabase,
)
from app.ml.registry import load_verified_bundle, model_registry
from app.ml.trainer import ExperimentOutput, run_and_persist_experiment, run_ocsvm_scalability_benchmark
from app.services.replay_service import bulk_score_operational_slice
from app.services.supabase_client import get_service_supabase_client

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logging.getLogger("shap").setLevel(logging.WARNING)
logger = logging.getLogger("phase5_pipeline")

RAW_CSV = ROOT / "data" / "raw" / "HI-Small_Trans.csv"
PATTERNS_TXT = ROOT / "data" / "raw" / "HI-Small_Patterns.txt"
ACCOUNTS_CSV = ROOT / "data" / "raw" / "HI-Small_accounts.csv"
PARQUET_OUT = ROOT / "data" / "processed" / "hi_small_features.parquet"
MANIFEST_OUT = ROOT / "data" / "processed" / "hi_small_manifest.json"
SCALABILITY_OUT = ROOT / "data" / "processed" / "scalability_benchmark.json"
SUMMARY_OUT = ROOT / "data" / "processed" / "ml_experiments_summary.json"


async def resolve_or_create_pipeline_owner() -> UUID:
    """Resolve an existing user profile or create a genuine system researcher auth identity."""
    assert db_manager.pool is not None
    async with db_manager.pool.acquire() as conn:
        existing = await conn.fetchval(
            "SELECT id FROM public.user_profiles ORDER BY created_at ASC LIMIT 1"
        )
        if existing is not None:
            return existing

    client = get_service_supabase_client()
    sys_email = "research-pipeline@fraudgraph.local"
    created = client.auth.admin.create_user(
        {
            "email": sys_email,
            "password": secrets.token_urlsafe(32),
            "email_confirm": True,
            "user_metadata": {"display_name": "FraudGraph Research Pipeline"},
        }
    )
    user_id = UUID(str(created.user.id))
    # Verify trigger created user_profiles row
    async with db_manager.pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO public.user_profiles (id, email, display_name)
            VALUES ($1, $2, $3)
            ON CONFLICT (id) DO NOTHING
            """,
            user_id,
            sys_email,
            "FraudGraph Research Pipeline",
        )
    return user_id


async def main() -> None:
    # Stage 1: Build verified full Parquet feature matrix before opening DB pool
    if PARQUET_OUT.exists() and MANIFEST_OUT.exists():
        logger.info("Reusing existing compiled Parquet feature matrix: %s", PARQUET_OUT)
        manifest = json.loads(MANIFEST_OUT.read_text(encoding="utf-8"))
    else:
        logger.info("Stage 1: Auditing %s and compiling causal features -> %s", RAW_CSV.name, PARQUET_OUT.name)
        audit = build_feature_parquet_from_csv(
            csv_path=RAW_CSV,
            parquet_out=PARQUET_OUT,
            manifest_out=MANIFEST_OUT,
            patterns_path=PATTERNS_TXT,
            dataset_key="hi_small_v1",
        )
        manifest = {"audit": audit.__dict__}
        gc.collect()

    settings = get_settings()
    for attempt in range(1, 4):
        try:
            await db_manager.initialize(settings)
            break
        except Exception as exc:
            logger.warning("DB init attempt %d/3 failed (%s); retrying...", attempt, type(exc).__name__)
            if attempt == 3:
                raise
            await asyncio.sleep(2.5 * attempt)
    assert db_manager.pool is not None
    pool = db_manager.pool

    owner_id = await resolve_or_create_pipeline_owner()
    logger.info("Pipeline owner_id resolved: %s", owner_id)

    # Stage 2: Ingest operational chronological slice (100,000 rows in held-out Test)
    async with pool.acquire() as conn:
        existing_ds = await conn.fetchrow(
            """
            SELECT d.id, d.operational_rows, d.quality_summary,
                   (SELECT count(*) FROM public.transactions t WHERE t.dataset_id = d.id) AS tx_cnt,
                   (SELECT count(*) FROM public.accounts a WHERE a.dataset_id = d.id) AS acct_cnt
            FROM public.datasets d
            WHERE d.sha256_hash = $1 AND d.source_type = 'ibm_aml_hi_small'
            LIMIT 1
            """,
            manifest["audit"]["raw_sha256"],
        )

    if existing_ds is not None and int(existing_ds["tx_cnt"]) >= 100_000:
        qs = existing_ds["quality_summary"]
        if isinstance(qs, str):
            qs = json.loads(qs)
        dataset_id = existing_ds["id"]
        ingest_res = {
            "dataset_id": str(dataset_id),
            "operational_rows": int(existing_ds["tx_cnt"]),
            "accounts_upserted": int(existing_ds["acct_cnt"]),
            "slice_illicit": int(qs.get("operational_slice_illicit", 0)),
            "slice_causal_range": [
                int(qs["operational_slice_causal_start"]),
                int(qs["operational_slice_causal_end"]),
            ],
            "reused_existing": True,
        }
        logger.info("Stage 2: Reusing existing operational slice in Supabase: %s", ingest_res)
    else:
        logger.info("Stage 2: Ingesting operational slice into Supabase PostgreSQL...")
        ingest_res = await ingest_operational_slice_to_supabase(
            pool=pool,
            parquet_path=PARQUET_OUT,
            manifest_path=MANIFEST_OUT,
            owner_id=owner_id,
            accounts_csv_path=ACCOUNTS_CSV,
            slice_rows=100_000,
        )
        dataset_id = UUID(ingest_res["dataset_id"])
        logger.info("Ingested operational slice: %s", ingest_res)

    # Stage 3: One-Class SVM scalability benchmarks (5k, 10k, 25k, 50k)
    if SCALABILITY_OUT.exists():
        scalability = json.loads(SCALABILITY_OUT.read_text(encoding="utf-8"))
        logger.info("Reusing existing scalability benchmark: %s", SCALABILITY_OUT)
    else:
        logger.info("Stage 3: Running OneClassSVM scalability benchmark (5k, 10k, 25k, 50k)...")
        scalability = run_ocsvm_scalability_benchmark(PARQUET_OUT)
        SCALABILITY_OUT.write_text(json.dumps(scalability, indent=2), encoding="utf-8")
        gc.collect()

    # Stage 4: Comparative ML Experiments (25k normal training samples, identical splits)
    # Note: clean any previous auto-seeded runs for crisp one-time benchmark table? No, always record genuinely!
    experiments_spec = [
        ("EXP-A: One-Class SVM Baseline (Tier 1 Tx)", "one_class_svm", "tier1_tx", 25_000),
        ("EXP-B: One-Class SVM Behaviour-Enhanced (Tier 2)", "one_class_svm", "tier2_behaviour", 25_000),
        ("EXP-C: One-Class SVM Graph-Enhanced (Tier 3)", "one_class_svm", "tier3_graph", 25_000),
        ("Benchmark: Isolation Forest (Tier 3)", "isolation_forest", "tier3_graph", 25_000),
        ("Benchmark: Local Outlier Factor Novelty (Tier 3)", "lof", "tier3_graph", 10_000),
    ]

    # Clean interrupted 'running'/'failed' rows from prior restart and reuse completed experiments
    async with pool.acquire() as conn:
        await conn.execute(
            "DELETE FROM public.ml_experiments WHERE dataset_id = $1 AND status IN ('running', 'failed')",
            dataset_id,
        )

    outputs = []
    for name, algo, tier, n_lim in experiments_spec:
        async with pool.acquire() as conn:
            done_row = await conn.fetchrow(
                """
                SELECT e.id AS exp_id, e.hyperparameters, e.train_runtime_sec,
                       m.id AS model_id, m.version_tag, m.storage_path, m.sha256_digest, m.feature_schema
                FROM public.ml_experiments e
                JOIN public.ml_models m ON m.experiment_id = e.id
                WHERE e.dataset_id = $1 AND e.name = $2 AND e.status = 'completed'
                ORDER BY e.created_at DESC
                LIMIT 1
                """,
                dataset_id,
                name,
            )
            if done_row is not None:
                eval_rows = await conn.fetch(
                    """
                    SELECT split_name, precision_score::float8, recall_score::float8, f1_score::float8,
                           average_precision::float8, fpr::float8, precision_at_k, confusion_matrix,
                           pr_curve_points, fp_slice_analysis, inference_p50_ms, inference_p95_ms, shap_benchmark
                    FROM public.ml_evaluations WHERE model_id = $1
                    """,
                    done_row["model_id"],
                )
            else:
                eval_rows = []

        if done_row is not None and len(eval_rows) >= 3:
            def _pj(v):
                return json.loads(v) if isinstance(v, str) else v

            ev_map = {}
            shap_b = {}
            for er in eval_rows:
                d = dict(er)
                for jf in ("precision_at_k", "confusion_matrix", "pr_curve_points", "fp_slice_analysis", "shap_benchmark"):
                    d[jf] = _pj(d[jf])
                if er["split_name"] == "test" and d["shap_benchmark"]:
                    shap_b = d["shap_benchmark"]
                ev_map[er["split_name"]] = d
            fs = _pj(done_row["feature_schema"])
            outputs.append(
                ExperimentOutput(
                    experiment_id=done_row["exp_id"],
                    model_id=done_row["model_id"],
                    version_tag=done_row["version_tag"],
                    algorithm=algo,
                    feature_tier=tier,
                    best_hyperparameters=_pj(done_row["hyperparameters"]),
                    train_runtime_sec=float(done_row["train_runtime_sec"] or 0.0),
                    validation_metrics=ev_map["validation"],
                    test_metrics=ev_map["test"],
                    unseen_typology_metrics=ev_map["unseen_typology"],
                    shap_benchmark=shap_b,
                    storage_path=done_row["storage_path"],
                    sha256_digest=done_row["sha256_digest"],
                    artifact_bytes=int(fs.get("artifact_bytes", 0)),
                )
            )
            logger.info("Stage 4: Reusing completed experiment %s (%s)", name, done_row["version_tag"])
            continue

        logger.info("Stage 4: Running %s (algo=%s, tier=%s, n=%d)...", name, algo, tier, n_lim)
        out = await run_and_persist_experiment(
            pool=pool,
            dataset_id=dataset_id,
            owner_id=owner_id,
            parquet_path=PARQUET_OUT,
            manifest_path=MANIFEST_OUT,
            name=name,
            algorithm=algo,
            feature_tier=tier,
            normal_sample_limit=n_lim,
            random_seed=42,
            hyperparameters={"n_neighbors": 25, "metric": "minkowski"} if algo == "lof" else None,
            activate=False,
        )
        outputs.append(out)
        gc.collect()

    # Select winning OneClassSVM model strictly by Validation Average Precision (never peeking at Test)
    ocsvm_runs = [o for o in outputs if o.algorithm == "one_class_svm"]
    best_ocsvm = max(ocsvm_runs, key=lambda o: o.validation_metrics["average_precision"])
    async with pool.acquire() as conn:
        await conn.execute("UPDATE public.ml_models SET is_active = false WHERE is_active = true")
        await conn.execute("UPDATE public.ml_models SET is_active = true WHERE id = $1", best_ocsvm.model_id)
    logger.info(
        "Activated validation-selected OneClassSVM model %s (%s, val_ap=%.5f)",
        best_ocsvm.version_tag,
        best_ocsvm.model_id,
        best_ocsvm.validation_metrics["average_precision"],
    )

    # Stage 5: Hydrate predictions, alerts, account risks & initial graph_snapshot for operational slice
    bundle = load_verified_bundle(
        local_path=ROOT / "data" / "artifacts" / f"{best_ocsvm.version_tag}.joblib",
        storage_path=best_ocsvm.storage_path,
        expected_sha256=best_ocsvm.sha256_digest,
        model_id=best_ocsvm.model_id,
    )
    model_registry.set_active(bundle)

    async with pool.acquire() as conn:
        already_pred_cnt = await conn.fetchval(
            """
            SELECT count(*)
            FROM public.predictions p
            JOIN public.transactions t ON t.id = p.transaction_id
            WHERE t.dataset_id = $1 AND p.model_id = $2
            """,
            dataset_id,
            best_ocsvm.model_id,
        )

    if int(already_pred_cnt or 0) >= 100_000:
        logger.info("Predictions already exist (%d rows); refreshing account risk aggregation cleanly...", already_pred_cnt)
        async with pool.acquire() as conn:
            await conn.execute(
                """
                WITH agg AS (
                  SELECT acct_id,
                         MAX(r) AS max_r,
                         AVG(r) AS avg_r
                  FROM (
                    SELECT t.from_account_id AS acct_id, p.composite_risk_score::float8 AS r
                    FROM public.predictions p
                    JOIN public.transactions t ON t.id = p.transaction_id
                    WHERE t.dataset_id = $1 AND p.model_id = $2
                    UNION ALL
                    SELECT t.to_account_id AS acct_id, p.composite_risk_score::float8 AS r
                    FROM public.predictions p
                    JOIN public.transactions t ON t.id = p.transaction_id
                    WHERE t.dataset_id = $1 AND p.model_id = $2
                  ) sub
                  GROUP BY acct_id
                ),
                al AS (
                  SELECT account_id, count(*)::float8 AS cnt
                  FROM public.alerts
                  WHERE dataset_id = $1 AND status != 'dismissed'
                  GROUP BY account_id
                ),
                scored AS (
                  SELECT agg.acct_id,
                         ROUND(LEAST(100.0, GREATEST(0.0,
                           0.45 * agg.max_r +
                           0.30 * agg.avg_r +
                           0.15 * LEAST(100.0, COALESCE(al.cnt, 0) * 25.0) +
                           0.10 * LEAST(100.0, COALESCE(al.cnt, 0) * 18.0)
                         ))::numeric, 2) AS final_score
                  FROM agg
                  LEFT JOIN al ON al.account_id = agg.acct_id
                )
                UPDATE public.accounts a
                SET account_risk_score = s.final_score,
                    risk_tier = CASE
                      WHEN s.final_score >= 85 THEN 'Critical'
                      WHEN s.final_score >= 70 THEN 'High'
                      WHEN s.final_score >= 40 THEN 'Medium'
                      ELSE 'Low'
                    END
                FROM scored s
                WHERE a.id = s.acct_id
                """,
                dataset_id,
                best_ocsvm.model_id,
            )
            alerts_cnt = await conn.fetchval("SELECT count(*) FROM public.alerts WHERE dataset_id = $1", dataset_id)
            high_risk_cnt = await conn.fetchval(
                "SELECT count(*) FROM public.accounts WHERE dataset_id = $1 AND risk_tier IN ('High', 'Critical')",
                dataset_id,
            )
        score_summary = {
            "scored_rows": int(already_pred_cnt),
            "alerts_total": int(alerts_cnt or 0),
            "high_risk_accounts": int(high_risk_cnt or 0),
            "reused_predictions": True,
        }
    else:
        s0, s1 = ingest_res["slice_causal_range"]
        df_all = pq.read_table(PARQUET_OUT).to_pandas()
        df_slice = df_all[(df_all["causal_index"] >= s0) & (df_all["causal_index"] < s1)].copy()
        del df_all
        gc.collect()

        async with pool.acquire() as conn:
            tx_rows = await conn.fetch(
                """
                SELECT id, source_row_index, from_account_id, to_account_id
                FROM public.transactions
                WHERE dataset_id = $1
                """,
                dataset_id,
            )
        causal_map = {int(r["source_row_index"]): dict(r) for r in tx_rows}
        score_summary = await bulk_score_operational_slice(
            pool=pool,
            dataset_id=dataset_id,
            bundle=bundle,
            parquet_features_df=df_slice,
            causal_index_to_tx=causal_map,
            chunk_size=5_000,
        )
    logger.info("Operational slice batch scoring summary: %s", score_summary)

    graph_engine.invalidate(dataset_id)
    cache = await graph_engine.get_or_build(dataset_id)
    clusters = graph_engine.get_clusters_summary(cache, limit=15)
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
            cache.agg_graph.number_of_nodes(),
            cache.multi_graph.number_of_edges(),
            len(set(cache.communities.values())) if cache.communities else 0,
            json.dumps(clusters),
        )
        db_bytes = await conn.fetchval("SELECT pg_database_size(current_database())")

    summary_payload = {
        "dataset_id": str(dataset_id),
        "ingest_summary": ingest_res,
        "score_summary": score_summary,
        "active_model_id": str(best_ocsvm.model_id),
        "active_version_tag": best_ocsvm.version_tag,
        "database_size_bytes": int(db_bytes),
        "database_size_mib": round(int(db_bytes) / (1024 * 1024), 2),
        "scalability": scalability,
        "experiments": [
            {
                "experiment_id": str(o.experiment_id),
                "model_id": str(o.model_id),
                "version_tag": o.version_tag,
                "algorithm": o.algorithm,
                "feature_tier": o.feature_tier,
                "hyperparameters": o.best_hyperparameters,
                "train_runtime_sec": o.train_runtime_sec,
                "artifact_bytes": o.artifact_bytes,
                "sha256_digest": o.sha256_digest,
                "validation": o.validation_metrics,
                "test": o.test_metrics,
                "unseen_typology": o.unseen_typology_metrics,
                "shap_benchmark": o.shap_benchmark,
            }
            for o in outputs
        ],
    }
    SUMMARY_OUT.write_text(json.dumps(summary_payload, indent=2), encoding="utf-8")
    logger.info("Phase 5 pipeline completed successfully! DB size: %.2f MiB", summary_payload["database_size_mib"])
    await db_manager.close()


if __name__ == "__main__":
    asyncio.run(main())
