"""Historical transaction replay engine, batch inference, and single-transaction live scoring."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from decimal import Decimal
import json
import logging
from typing import Any
from uuid import UUID, uuid4

import asyncpg
import pandas as pd

from app.ml.features import CausalFeatureState
from app.ml.registry import TrainedModelBundle, model_registry
from app.ml.schema import get_feature_columns
from app.ml.scorer import aggregate_account_risk, risk_tier_from_score
from app.services.analytics_service import invalidate_analytics_cache
from app.services.audit import record_audit_event

logger = logging.getLogger(__name__)


class ReplayEngineManager:
    """Manages active asynchronous historical replay tasks cleanly across checkpoints."""

    def __init__(self) -> None:
        self._tasks: dict[UUID, asyncio.Task[None]] = {}

    def is_running(self, session_id: UUID) -> bool:
        task = self._tasks.get(session_id)
        return task is not None and not task.done()

    async def shutdown(self) -> None:
        tasks = list(self._tasks.values())
        for t in tasks:
            t.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        self._tasks.clear()

    async def start_or_resume(
        self,
        pool: asyncpg.Pool,
        session_id: UUID,
        user_id: UUID,
    ) -> dict[str, Any]:
        async with pool.acquire() as conn:
            sess = await conn.fetchrow(
                """
                SELECT id, dataset_id, model_id, initiated_by, status, speed_multiplier::float8,
                       start_row_index, current_row_index, end_row_index,
                       processed_count, alerts_generated
                FROM public.replay_sessions
                WHERE id = $1 AND initiated_by = $2
                """,
                session_id,
                user_id,
            )
            if sess is None:
                raise LookupError("Replay session not found or unauthorized.")

            dataset_id = sess["dataset_id"]
            model_id = sess["model_id"]

            # Ensure a verified ML model is available
            bundle = await model_registry.load_model_by_id(pool, model_id=model_id)
            if bundle is None or bundle.model_id is None:
                raise RuntimeError("No trained ML model artifact is active or verified for replay.")

            end_idx = int(sess["end_row_index"])
            if end_idx <= 0:
                max_row = await conn.fetchval(
                    "SELECT COALESCE(MAX(source_row_index), 0) FROM public.transactions WHERE dataset_id = $1",
                    dataset_id,
                )
                end_idx = int(max_row or 0)

            await conn.execute(
                """
                UPDATE public.replay_sessions
                SET status = 'running', model_id = $2, end_row_index = $3, failure_reason = NULL
                WHERE id = $1
                """,
                session_id,
                bundle.model_id,
                end_idx,
            )

        await record_audit_event(
            actor_id=user_id,
            entity_type="replay_session",
            entity_id=str(session_id),
            action="replay_started",
            metadata={"dataset_id": str(dataset_id), "model_id": str(bundle.model_id)},
        )

        if not self.is_running(session_id):
            task = asyncio.create_task(self._run_loop(pool, session_id, bundle))
            self._tasks[session_id] = task
            task.add_done_callback(lambda _: self._tasks.pop(session_id, None))

        return await self.get_session(pool, session_id, user_id)

    async def pause(self, pool: asyncpg.Pool, session_id: UUID, user_id: UUID) -> dict[str, Any]:
        async with pool.acquire() as conn:
            res = await conn.execute(
                """
                UPDATE public.replay_sessions
                SET status = 'paused'
                WHERE id = $1 AND initiated_by = $2 AND status IN ('running', 'idle')
                """,
                session_id,
                user_id,
            )
        if res == "UPDATE 0":
            raise LookupError("Active replay session not found.")
        await record_audit_event(
            actor_id=user_id,
            entity_type="replay_session",
            entity_id=str(session_id),
            action="replay_paused",
        )
        return await self.get_session(pool, session_id, user_id)

    async def stop(self, pool: asyncpg.Pool, session_id: UUID, user_id: UUID) -> dict[str, Any]:
        async with pool.acquire() as conn:
            res = await conn.execute(
                """
                UPDATE public.replay_sessions
                SET status = 'stopped'
                WHERE id = $1 AND initiated_by = $2
                """,
                session_id,
                user_id,
            )
        if res == "UPDATE 0":
            raise LookupError("Replay session not found.")
        await record_audit_event(
            actor_id=user_id,
            entity_type="replay_session",
            entity_id=str(session_id),
            action="replay_stopped",
        )
        return await self.get_session(pool, session_id, user_id)

    async def reset(self, pool: asyncpg.Pool, session_id: UUID, user_id: UUID) -> dict[str, Any]:
        """Reset replay checkpoint safely without deleting source transactions or accounts."""
        async with pool.acquire() as conn:
            res = await conn.execute(
                """
                UPDATE public.replay_sessions
                SET status = 'idle',
                    current_row_index = start_row_index,
                    processed_count = 0,
                    alerts_generated = 0,
                    failure_reason = NULL
                WHERE id = $1 AND initiated_by = $2
                """,
                session_id,
                user_id,
            )
        if res == "UPDATE 0":
            raise LookupError("Replay session not found.")
        await record_audit_event(
            actor_id=user_id,
            entity_type="replay_session",
            entity_id=str(session_id),
            action="replay_reset",
        )
        return await self.get_session(pool, session_id, user_id)

    async def set_speed(
        self,
        pool: asyncpg.Pool,
        session_id: UUID,
        user_id: UUID,
        speed_multiplier: float,
    ) -> dict[str, Any]:
        if speed_multiplier not in (1.0, 2.0, 5.0, 10.0, 25.0):
            raise ValueError("speed_multiplier must be one of 1.0, 2.0, 5.0, 10.0, 25.0")
        async with pool.acquire() as conn:
            res = await conn.execute(
                """
                UPDATE public.replay_sessions
                SET speed_multiplier = $3
                WHERE id = $1 AND initiated_by = $2
                """,
                session_id,
                user_id,
                speed_multiplier,
            )
        if res == "UPDATE 0":
            raise LookupError("Replay session not found.")
        return await self.get_session(pool, session_id, user_id)

    async def get_session(self, pool: asyncpg.Pool, session_id: UUID, user_id: UUID) -> dict[str, Any]:
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                SELECT id, dataset_id, model_id, initiated_by, status, speed_multiplier::float8,
                       start_row_index, current_row_index, end_row_index,
                       processed_count, alerts_generated, failure_reason,
                       created_at, updated_at
                FROM public.replay_sessions
                WHERE id = $1 AND initiated_by = $2
                """,
                session_id,
                user_id,
            )
        if row is None:
            raise LookupError("Replay session not found.")
        return dict(row)

    async def _run_loop(
        self,
        pool: asyncpg.Pool,
        session_id: UUID,
        bundle: TrainedModelBundle,
    ) -> None:
        try:
            async with pool.acquire() as conn:
                sess = await conn.fetchrow(
                    "SELECT dataset_id, current_row_index, end_row_index FROM public.replay_sessions WHERE id = $1",
                    session_id,
                )
            if sess is None:
                return
            dataset_id = sess["dataset_id"]
            cursor_row = int(sess["current_row_index"])
            end_row = int(sess["end_row_index"])

            # Causal warm-up over operational transactions preceding current_row_index
            causal_state = await build_causal_state_until(
                pool=pool,
                dataset_id=dataset_id,
                before_row_index=cursor_row,
                bundle=bundle,
            )

            while True:
                async with pool.acquire() as conn:
                    state = await conn.fetchrow(
                        "SELECT status, speed_multiplier::float8, current_row_index, end_row_index FROM public.replay_sessions WHERE id = $1",
                        session_id,
                    )
                    if state is None or state["status"] != "running":
                        break
                    speed = float(state["speed_multiplier"])
                    cursor_row = int(state["current_row_index"])
                    end_row = int(state["end_row_index"])
                    batch_limit = min(40, max(5, int(speed * 2)))

                    tx_rows = await conn.fetch(
                        """
                        SELECT t.id, t.source_row_index, t.tx_timestamp, t.from_account_id, t.to_account_id,
                               fa.canonical_account_id AS canonical_from,
                               ta.canonical_account_id AS canonical_to,
                               t.from_bank_code, t.to_bank_code,
                               t.amount_received::float8, t.receiving_currency,
                               t.amount_paid::float8, t.payment_currency,
                               t.payment_format
                        FROM public.transactions t
                        JOIN public.accounts fa ON fa.id = t.from_account_id
                        JOIN public.accounts ta ON ta.id = t.to_account_id
                        WHERE t.dataset_id = $1
                          AND t.source_row_index >= $2
                          AND t.source_row_index <= $3
                        ORDER BY t.tx_timestamp ASC, t.source_row_index ASC
                        LIMIT $4
                        """,
                        dataset_id,
                        cursor_row,
                        end_row,
                        batch_limit,
                    )

                if not tx_rows:
                    async with pool.acquire() as conn:
                        await conn.execute(
                            "UPDATE public.replay_sessions SET status = 'completed' WHERE id = $1 AND status = 'running'",
                            session_id,
                        )
                    break

                processed, alerts_new, last_row_idx = await score_and_persist_tx_batch(
                    pool=pool,
                    dataset_id=dataset_id,
                    bundle=bundle,
                    causal_state=causal_state,
                    tx_rows=[dict(r) for r in tx_rows],
                )

                next_cursor = last_row_idx + 1
                async with pool.acquire() as conn:
                    await conn.execute(
                        """
                        UPDATE public.replay_sessions
                        SET current_row_index = $2,
                            processed_count = processed_count + $3,
                            alerts_generated = alerts_generated + $4
                        WHERE id = $1 AND status = 'running'
                        """,
                        session_id,
                        next_cursor,
                        processed,
                        alerts_new,
                    )

                await asyncio.sleep(max(0.06, 0.45 / max(1.0, speed)))
        except Exception as exc:
            logger.exception("Replay session %s crashed", session_id)
            async with pool.acquire() as conn:
                await conn.execute(
                    """
                    UPDATE public.replay_sessions
                    SET status = 'failed', failure_reason = $2
                    WHERE id = $1
                    """,
                    session_id,
                    f"{type(exc).__name__}: {str(exc)[:250]}",
                )


replay_manager = ReplayEngineManager()


async def build_causal_state_until(
    pool: asyncpg.Pool,
    dataset_id: UUID,
    before_row_index: int,
    bundle: TrainedModelBundle,
    max_warmup_rows: int = 25_000,
) -> CausalFeatureState:
    """Warm CausalFeatureState using strictly prior operational transactions (no labels read)."""
    state = CausalFeatureState(
        fx_table=bundle.fx_table,
        median_hist_usd=bundle.median_hist_usd,
        median_interarrival_secs=bundle.median_interarrival_secs,
    )
    if before_row_index <= 0:
        return state

    async with pool.acquire() as conn:
        prior = await conn.fetch(
            """
            SELECT t.source_row_index, t.tx_timestamp,
                   fa.canonical_account_id AS canonical_from,
                   ta.canonical_account_id AS canonical_to,
                   t.from_bank_code, t.to_bank_code,
                   t.amount_received::float8, t.receiving_currency,
                   t.amount_paid::float8, t.payment_currency,
                   t.payment_format
            FROM public.transactions t
            JOIN public.accounts fa ON fa.id = t.from_account_id
            JOIN public.accounts ta ON ta.id = t.to_account_id
            WHERE t.dataset_id = $1 AND t.source_row_index < $2
            ORDER BY t.tx_timestamp DESC, t.source_row_index DESC
            LIMIT $3
            """,
            dataset_id,
            before_row_index,
            max_warmup_rows,
        )
    # Reverse into causal ascending order before updating state
    for r in reversed(prior):
        ts_dt: datetime = r["tx_timestamp"]
        state.extract_and_update(
            ts_sec=int(ts_dt.timestamp()),
            hour=ts_dt.hour,
            dow=ts_dt.weekday(),
            canonical_from=r["canonical_from"],
            canonical_to=r["canonical_to"],
            from_bank=r["from_bank_code"],
            to_bank=r["to_bank_code"],
            amount_paid=float(r["amount_paid"]),
            payment_currency=r["payment_currency"],
            amount_received=float(r["amount_received"]),
            receiving_currency=r["receiving_currency"],
            payment_format=r["payment_format"],
        )
    return state


async def score_and_persist_tx_batch(
    pool: asyncpg.Pool,
    dataset_id: UUID,
    bundle: TrainedModelBundle,
    causal_state: CausalFeatureState,
    tx_rows: list[dict[str, Any]],
    *,
    max_alerts_per_batch: int = 1000,
) -> tuple[int, int, int]:
    """Extract causal features -> score batch -> idempotently upsert predictions, alerts & account risk."""
    if not tx_rows or bundle.model_id is None:
        return 0, 0, 0

    num_cols, cat_cols = get_feature_columns(bundle.feature_tier)
    ordered_cols = num_cols + cat_cols

    feat_dicts: list[dict[str, Any]] = []
    last_row_idx = 0
    for r in tx_rows:
        ts_dt: datetime = r["tx_timestamp"]
        feats = causal_state.extract_and_update(
            ts_sec=int(ts_dt.timestamp()),
            hour=ts_dt.hour,
            dow=ts_dt.weekday(),
            canonical_from=r["canonical_from"],
            canonical_to=r["canonical_to"],
            from_bank=r["from_bank_code"],
            to_bank=r["to_bank_code"],
            amount_paid=float(r["amount_paid"]),
            payment_currency=r["payment_currency"],
            amount_received=float(r["amount_received"]),
            receiving_currency=r["receiving_currency"],
            payment_format=r["payment_format"],
        )
        feat_dicts.append(feats)
        last_row_idx = int(r["source_row_index"])

    df_feats = pd.DataFrame(feat_dicts)[ordered_cols]
    scored = model_registry.score_feature_dataframe(bundle, df_feats, include_perturbation=True)

    alerts_inserted = 0
    touched_accounts: set[UUID] = set()
    tx_ids = [r["id"] for r in tx_rows]

    async with pool.acquire() as conn:
        async with conn.transaction():
            pred_records = []
            for tx_row, pred in zip(tx_rows, scored):
                # Store compact top-4 deviations on non-flagged rows to protect Free-Tier storage budget
                devs = pred["statistical_deviations"]
                if not pred["is_flagged"] and not pred["is_uncertain_boundary"]:
                    devs = {
                        "method": devs.get("method"),
                        "top_deviations": devs.get("top_deviations", [])[:3],
                    }
                pred_records.append(
                    (
                        tx_row["id"],
                        bundle.model_id,
                        float(pred["raw_anomaly_score"]),
                        Decimal(f"{pred['composite_risk_score']:.2f}"),
                        bool(pred["is_flagged"]),
                        bool(pred["is_uncertain_boundary"]),
                        float(pred["inference_latency_ms"]),
                        json.dumps(devs),
                        json.dumps(pred["perturbation_sensitivity"]),
                    )
                )
                touched_accounts.add(tx_row["from_account_id"])
                touched_accounts.add(tx_row["to_account_id"])

            await conn.executemany(
                """
                INSERT INTO public.predictions (
                  transaction_id, model_id, raw_anomaly_score, composite_risk_score,
                  calibrated_probability, is_flagged, is_uncertain_boundary,
                  inference_latency_ms, statistical_deviations, perturbation_sensitivity
                )
                VALUES ($1, $2, $3, $4, NULL, $5, $6, $7, $8::jsonb, $9::jsonb)
                ON CONFLICT (transaction_id, model_id) DO UPDATE SET
                  raw_anomaly_score = EXCLUDED.raw_anomaly_score,
                  composite_risk_score = EXCLUDED.composite_risk_score,
                  is_flagged = EXCLUDED.is_flagged,
                  is_uncertain_boundary = EXCLUDED.is_uncertain_boundary,
                  inference_latency_ms = EXCLUDED.inference_latency_ms,
                  statistical_deviations = EXCLUDED.statistical_deviations,
                  perturbation_sensitivity = EXCLUDED.perturbation_sensitivity
                """,
                pred_records,
            )

            flagged_tx_ids = [
                tx_row["id"] for tx_row, pred in zip(tx_rows, scored) if pred["is_flagged"]
            ]
            if flagged_tx_ids and max_alerts_per_batch > 0:
                existing_alert_rows = await conn.fetch(
                    "SELECT transaction_id FROM public.alerts WHERE transaction_id = ANY($1::uuid[])",
                    flagged_tx_ids,
                )
                already_alerted = {r["transaction_id"] for r in existing_alert_rows}
                pred_id_rows = await conn.fetch(
                    """
                    SELECT id, transaction_id FROM public.predictions
                    WHERE model_id = $1 AND transaction_id = ANY($2::uuid[])
                    """,
                    bundle.model_id,
                    flagged_tx_ids,
                )
                tx_to_pred_id = {r["transaction_id"]: r["id"] for r in pred_id_rows}

                alert_records = []
                for tx_row, pred in zip(tx_rows, scored):
                    if not pred["is_flagged"] or tx_row["id"] in already_alerted:
                        continue
                    if len(alert_records) >= max_alerts_per_batch:
                        break
                    severity = risk_tier_from_score(pred["composite_risk_score"])
                    top_devs = pred["statistical_deviations"].get("top_deviations", [])
                    top_names = ", ".join(d["feature"] for d in top_devs[:3]) or "multivariate boundary deviation"
                    trigger_reason = (
                        f"{bundle.algorithm} ({bundle.feature_tier}) anomaly threshold exceeded "
                        f"[score={pred['raw_anomaly_score']:.3f}]; top deviations: {top_names}"
                    )
                    alert_records.append(
                        (
                            dataset_id,
                            tx_row["id"],
                            tx_row["from_account_id"],
                            tx_to_pred_id.get(tx_row["id"]),
                            severity,
                            trigger_reason,
                            float(pred["raw_anomaly_score"]),
                            Decimal(f"{pred['composite_risk_score']:.2f}"),
                            bool(pred["is_uncertain_boundary"]),
                        )
                    )

                if alert_records:
                    await conn.executemany(
                        """
                        INSERT INTO public.alerts (
                          dataset_id, transaction_id, account_id, prediction_id,
                          severity, status, trigger_reason, raw_anomaly_score,
                          composite_risk_score, is_uncertain_boundary
                        )
                        VALUES ($1, $2, $3, $4, $5, 'new', $6, $7, $8, $9)
                        """,
                        alert_records,
                    )
                    alerts_inserted = len(alert_records)

            # Refresh account-level risk aggregation for touched accounts
            if touched_accounts:
                acct_list = list(touched_accounts)
                score_rows = await conn.fetch(
                    """
                    SELECT t.from_account_id AS acct_id, p.composite_risk_score::float8 AS r
                    FROM public.predictions p
                    JOIN public.transactions t ON t.id = p.transaction_id
                    WHERE p.model_id = $1 AND t.from_account_id = ANY($2::uuid[])
                    UNION ALL
                    SELECT t.to_account_id AS acct_id, p.composite_risk_score::float8 AS r
                    FROM public.predictions p
                    JOIN public.transactions t ON t.id = p.transaction_id
                    WHERE p.model_id = $1 AND t.to_account_id = ANY($2::uuid[])
                    """,
                    bundle.model_id,
                    acct_list,
                )
                alert_counts_rows = await conn.fetch(
                    """
                    SELECT account_id, count(*) AS cnt
                    FROM public.alerts
                    WHERE dataset_id = $1 AND account_id = ANY($2::uuid[]) AND status != 'dismissed'
                    GROUP BY account_id
                    """,
                    dataset_id,
                    acct_list,
                )
                acct_scores_map: dict[UUID, list[float]] = {a: [] for a in acct_list}
                for sr in score_rows:
                    acct_scores_map.setdefault(sr["acct_id"], []).append(float(sr["r"]))
                alert_cnt_map = {ar["account_id"]: int(ar["cnt"]) for ar in alert_counts_rows}

                acct_updates = []
                for acct_id in acct_list:
                    agg_score, agg_tier = aggregate_account_risk(
                        tx_risk_scores=acct_scores_map.get(acct_id, []),
                        alert_count=alert_cnt_map.get(acct_id, 0),
                        graph_exposure_score=min(100.0, alert_cnt_map.get(acct_id, 0) * 18.0),
                    )
                    acct_updates.append((acct_id, Decimal(f"{agg_score:.2f}"), agg_tier))

                await conn.executemany(
                    """
                    UPDATE public.accounts
                    SET account_risk_score = $2, risk_tier = $3
                    WHERE id = $1
                    """,
                    acct_updates,
                )

    invalidate_analytics_cache()
    return len(tx_rows), alerts_inserted, last_row_idx


async def bulk_score_operational_slice(
    pool: asyncpg.Pool,
    dataset_id: UUID,
    bundle: TrainedModelBundle,
    parquet_features_df: pd.DataFrame,
    causal_index_to_tx: dict[int, dict[str, Any]],
    *,
    chunk_size: int = 10_000,
) -> dict[str, Any]:
    """High-throughput initial scoring of the ingested operational slice via PostgreSQL COPY."""
    if bundle.model_id is None:
        raise ValueError("Model bundle missing persisted model_id")

    num_cols, cat_cols = get_feature_columns(bundle.feature_tier)
    ordered_cols = num_cols + cat_cols
    total_scored = 0
    total_flagged = 0
    total_alerts = 0
    acct_scores: dict[UUID, list[float]] = {}
    acct_alert_cnt: dict[UUID, int] = {}

    async with pool.acquire() as conn:
        for start in range(0, len(parquet_features_df), chunk_size):
            end = min(start + chunk_size, len(parquet_features_df))
            chunk_df = parquet_features_df.iloc[start:end]
            scored = model_registry.score_feature_dataframe(
                bundle, chunk_df[ordered_cols], include_perturbation=False
            )
            pred_rows = []
            flagged_meta: list[tuple[UUID, UUID, float, float, bool, str]] = []
            c_indices = chunk_df["causal_index"].to_numpy(dtype=int)

            for idx, pred in zip(c_indices, scored):
                tx_meta = causal_index_to_tx.get(int(idx))
                if tx_meta is None:
                    continue
                tx_uuid = tx_meta["id"]
                from_uuid = tx_meta["from_account_id"]
                to_uuid = tx_meta["to_account_id"]

                devs = pred["statistical_deviations"]
                if not pred["is_flagged"] and not pred["is_uncertain_boundary"]:
                    devs = {"method": devs.get("method"), "top_deviations": devs.get("top_deviations", [])[:3]}

                pred_rows.append(
                    (
                        tx_uuid,
                        bundle.model_id,
                        float(pred["raw_anomaly_score"]),
                        Decimal(f"{pred['composite_risk_score']:.2f}"),
                        None,
                        bool(pred["is_flagged"]),
                        bool(pred["is_uncertain_boundary"]),
                        float(pred["inference_latency_ms"]),
                        json.dumps(devs),
                        "{}",
                    )
                )
                r_val = float(pred["composite_risk_score"])
                acct_scores.setdefault(from_uuid, []).append(r_val)
                acct_scores.setdefault(to_uuid, []).append(r_val)

                if pred["is_flagged"]:
                    total_flagged += 1
                    top_devs = pred["statistical_deviations"].get("top_deviations", [])
                    top_names = ", ".join(d["feature"] for d in top_devs[:3]) or "multivariate anomaly"
                    reason = (
                        f"{bundle.algorithm} ({bundle.feature_tier}) anomaly detected "
                        f"[score={pred['raw_anomaly_score']:.3f}]; deviations: {top_names}"
                    )
                    flagged_meta.append(
                        (
                            tx_uuid,
                            from_uuid,
                            float(pred["raw_anomaly_score"]),
                            float(pred["composite_risk_score"]),
                            bool(pred["is_uncertain_boundary"]),
                            reason,
                        )
                    )
                    acct_alert_cnt[from_uuid] = acct_alert_cnt.get(from_uuid, 0) + 1

            async with conn.transaction():
                await conn.execute(
                    """
                    CREATE TEMP TABLE tmp_pred_bulk (
                      transaction_id UUID,
                      model_id UUID,
                      raw_anomaly_score DOUBLE PRECISION,
                      composite_risk_score NUMERIC(5,2),
                      calibrated_probability NUMERIC(6,5),
                      is_flagged BOOLEAN,
                      is_uncertain_boundary BOOLEAN,
                      inference_latency_ms DOUBLE PRECISION,
                      statistical_deviations JSONB,
                      perturbation_sensitivity JSONB
                    ) ON COMMIT DROP
                    """
                )
                await conn.copy_records_to_table("tmp_pred_bulk", records=pred_rows, timeout=120.0)
                await conn.execute(
                    """
                    INSERT INTO public.predictions (
                      transaction_id, model_id, raw_anomaly_score, composite_risk_score,
                      calibrated_probability, is_flagged, is_uncertain_boundary,
                      inference_latency_ms, statistical_deviations, perturbation_sensitivity
                    )
                    SELECT transaction_id, model_id, raw_anomaly_score, composite_risk_score,
                           calibrated_probability, is_flagged, is_uncertain_boundary,
                           inference_latency_ms, statistical_deviations, perturbation_sensitivity
                    FROM tmp_pred_bulk
                    ON CONFLICT (transaction_id, model_id) DO UPDATE SET
                      raw_anomaly_score = EXCLUDED.raw_anomaly_score,
                      composite_risk_score = EXCLUDED.composite_risk_score,
                      is_flagged = EXCLUDED.is_flagged,
                      is_uncertain_boundary = EXCLUDED.is_uncertain_boundary,
                      inference_latency_ms = EXCLUDED.inference_latency_ms,
                      statistical_deviations = EXCLUDED.statistical_deviations
                    """
                )

                if flagged_meta:
                    f_tx_ids = [f[0] for f in flagged_meta]
                    existing = await conn.fetch(
                        "SELECT transaction_id FROM public.alerts WHERE transaction_id = ANY($1::uuid[])",
                        f_tx_ids,
                    )
                    existing_set = {r["transaction_id"] for r in existing}
                    pred_ids = await conn.fetch(
                        "SELECT id, transaction_id FROM public.predictions WHERE model_id = $1 AND transaction_id = ANY($2::uuid[])",
                        bundle.model_id,
                        f_tx_ids,
                    )
                    tx_to_pid = {r["transaction_id"]: r["id"] for r in pred_ids}
                    alert_rows = []
                    for tx_u, acct_u, r_score, c_risk, is_unc, reason in flagged_meta:
                        if tx_u in existing_set:
                            continue
                        alert_rows.append(
                            (
                                dataset_id,
                                tx_u,
                                acct_u,
                                tx_to_pid.get(tx_u),
                                risk_tier_from_score(c_risk),
                                reason,
                                r_score,
                                Decimal(f"{c_risk:.2f}"),
                                is_unc,
                            )
                        )
                    if alert_rows:
                        await conn.executemany(
                            """
                            INSERT INTO public.alerts (
                              dataset_id, transaction_id, account_id, prediction_id,
                              severity, status, trigger_reason, raw_anomaly_score,
                              composite_risk_score, is_uncertain_boundary
                            )
                            VALUES ($1, $2, $3, $4, $5, 'new', $6, $7, $8, $9)
                            """,
                            alert_rows,
                        )
                        total_alerts += len(alert_rows)

            total_scored += len(pred_rows)

        # Update all touched account risk aggregations cleanly
        acct_updates = []
        for acct_u, r_list in acct_scores.items():
            acnt = acct_alert_cnt.get(acct_u, 0)
            agg_s, agg_t = aggregate_account_risk(
                tx_risk_scores=r_list,
                alert_count=acnt,
                graph_exposure_score=min(100.0, acnt * 18.0),
            )
            acct_updates.append((acct_u, Decimal(f"{agg_s:.2f}"), agg_t))
        if acct_updates:
            async with conn.transaction():
                await conn.execute(
                    """
                    CREATE TEMP TABLE tmp_acct_risk_upd (
                      acct_id UUID,
                      account_risk_score NUMERIC(5,2),
                      risk_tier TEXT
                    ) ON COMMIT DROP
                    """
                )
                await conn.copy_records_to_table("tmp_acct_risk_upd", records=acct_updates, timeout=120.0)
                await conn.execute(
                    """
                    UPDATE public.accounts a
                    SET account_risk_score = u.account_risk_score,
                        risk_tier = u.risk_tier
                    FROM tmp_acct_risk_upd u
                    WHERE a.id = u.acct_id
                    """
                )

    return {
        "scored_rows": total_scored,
        "flagged_rows": total_flagged,
        "alerts_inserted": total_alerts,
        "accounts_updated": len(acct_updates),
    }
