"""Trusted ML model bundle serialization, SHA-256 verification, and active model registry."""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import logging
from pathlib import Path
import time
from typing import Any
from uuid import UUID

import asyncpg
import joblib
import numpy as np
import pandas as pd
import sklearn

from app.ml.schema import get_feature_columns
from app.ml.scorer import (
    ScoreMappingConfig,
    anomaly_to_composite_risk,
    decision_to_anomaly_score,
)
from app.ml.xai_foundations import (
    compute_local_perturbation_sensitivity,
    compute_statistical_deviations,
)
from app.services.supabase_client import get_service_supabase_client

logger = logging.getLogger(__name__)

DEFAULT_ARTIFACTS_DIR = Path(__file__).resolve().parents[3] / "data" / "artifacts"
MAX_MODEL_ARTIFACT_BYTES = 47_185_920  # 45 MiB safety margin under Supabase 50 MB Storage limit


@dataclass
class TrainedModelBundle:
    version_tag: str
    algorithm: str
    feature_tier: str
    preprocessor: Any
    estimator: Any
    numeric_cols: list[str]
    categorical_cols: list[str]
    fx_table: dict[str, float]
    median_hist_usd: float
    median_interarrival_secs: float
    reference_stats: dict[str, Any]
    score_config: ScoreMappingConfig
    sklearn_version: str
    model_id: UUID | None = None


def compute_bytes_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(4 * 1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def serialize_bundle_to_disk(bundle: TrainedModelBundle, out_path: Path) -> tuple[str, int]:
    """Serialize TrainedModelBundle with compression and return (sha256_hex, size_bytes)."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, out_path, compress=3)
    sha256_hex = compute_bytes_sha256(out_path)
    size_bytes = out_path.stat().st_size
    return sha256_hex, size_bytes


def upload_model_to_supabase_storage(local_path: Path, storage_path: str) -> str:
    """Upload serialized .joblib bundle into the private 'models' Supabase Storage bucket."""
    size_bytes = local_path.stat().st_size
    if size_bytes > MAX_MODEL_ARTIFACT_BYTES:
        raise ValueError(
            f"Model artifact {local_path.name} ({size_bytes} bytes) exceeds 45 MiB Supabase Storage cap."
        )
    raw = local_path.read_bytes()
    from app.core.config import get_settings
    from supabase import ClientOptions, create_client
    import httpx

    settings = get_settings()
    last_exc: Exception | None = None
    for attempt, delay in enumerate((1.5, 4.0, 9.0), start=1):
        try:
            opts = ClientOptions(
                persist_session=False,
                auto_refresh_token=False,
                httpx_client=httpx.Client(timeout=120.0),
                storage_client_timeout=120,
            )
            client = create_client(
                settings.NEXT_PUBLIC_SUPABASE_URL.strip(),
                settings.SUPABASE_SECRET_KEY.get_secret_value().strip(),
                options=opts,
            )
            client.storage.from_("models").upload(
                path=storage_path,
                file=raw,
                file_options={"content-type": "application/octet-stream", "upsert": "true"},
            )
            return storage_path
        except Exception as exc:
            last_exc = exc
            logger.warning("Storage upload attempt %d/3 failed (%s); retrying in %.1fs...", attempt, type(exc).__name__, delay)
            time.sleep(delay)
    assert last_exc is not None
    raise last_exc


def load_verified_bundle(
    *,
    local_path: Path,
    storage_path: str | None,
    expected_sha256: str,
    model_id: UUID | None = None,
) -> TrainedModelBundle:
    """Download if absent, verify exact SHA-256 BEFORE joblib.load, and validate version metadata."""
    local_path.parent.mkdir(parents=True, exist_ok=True)
    if not local_path.exists():
        if not storage_path:
            raise FileNotFoundError(f"Model artifact missing locally ({local_path}) and no storage_path set.")
        client = get_service_supabase_client()
        raw = client.storage.from_("models").download(storage_path)
        local_path.write_bytes(raw)

    actual_sha = compute_bytes_sha256(local_path)
    if actual_sha.lower() != expected_sha256.lower():
        raise ValueError(
            f"SHA-256 verification failed for {local_path.name}: expected {expected_sha256}, got {actual_sha}"
        )

    bundle: TrainedModelBundle = joblib.load(local_path)
    if not isinstance(bundle, TrainedModelBundle):
        raise TypeError("Deserialized artifact is not a TrainedModelBundle.")
    if model_id is not None:
        bundle.model_id = model_id
    if bundle.sklearn_version != sklearn.__version__:
        logger.warning(
            "Bundle %s trained under sklearn=%s, current runtime=%s",
            bundle.version_tag,
            bundle.sklearn_version,
            sklearn.__version__,
        )
    return bundle


class ActiveModelRegistry:
    """In-process verified ML model cache synchronized with Supabase ml_models."""

    def __init__(self) -> None:
        self._active_bundle: TrainedModelBundle | None = None
        self._bundle_cache: dict[UUID, TrainedModelBundle] = {}

    def is_loaded(self) -> bool:
        return self._active_bundle is not None

    def get_active(self) -> TrainedModelBundle | None:
        return self._active_bundle

    def set_active(self, bundle: TrainedModelBundle) -> None:
        self._active_bundle = bundle
        if bundle.model_id is not None:
            self._bundle_cache[bundle.model_id] = bundle

    async def load_model_by_id(
        self,
        pool: asyncpg.Pool,
        model_id: UUID | None = None,
        artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    ) -> TrainedModelBundle | None:
        """Load the specified model_id (or active ml_models row) with SHA-256 verification."""
        if model_id is not None and model_id in self._bundle_cache:
            return self._bundle_cache[model_id]

        async with pool.acquire() as conn:
            if model_id is not None:
                row = await conn.fetchrow(
                    """
                    SELECT m.id, m.version_tag, m.storage_path, m.sha256_digest, m.is_active
                    FROM public.ml_models m
                    WHERE m.id = $1
                    """,
                    model_id,
                )
            else:
                row = await conn.fetchrow(
                    """
                    SELECT m.id, m.version_tag, m.storage_path, m.sha256_digest, m.is_active
                    FROM public.ml_models m
                    WHERE m.is_active = true
                    LIMIT 1
                    """
                )
        if row is None:
            return None

        local_file = artifacts_dir / Path(row["storage_path"]).name
        bundle = load_verified_bundle(
            local_path=local_file,
            storage_path=row["storage_path"],
            expected_sha256=row["sha256_digest"],
            model_id=row["id"],
        )
        self._bundle_cache[row["id"]] = bundle
        if row["is_active"]:
            self._active_bundle = bundle
        return bundle

    def score_feature_dataframe(
        self,
        bundle: TrainedModelBundle,
        df_features: pd.DataFrame,
        *,
        include_perturbation: bool = False,
    ) -> list[dict[str, Any]]:
        """Run inference over a pre-engineered feature DataFrame using zero ground-truth labels."""
        t0 = time.perf_counter()
        num_cols, cat_cols = get_feature_columns(bundle.feature_tier)
        ordered_cols = num_cols + cat_cols
        X_df = df_features[ordered_cols]
        X_trans = bundle.preprocessor.transform(X_df)

        raw_decision = bundle.estimator.decision_function(X_trans)
        anomaly_scores = decision_to_anomaly_score(raw_decision)
        risk_scores = anomaly_to_composite_risk(anomaly_scores, bundle.score_config)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        per_tx_ms = elapsed_ms / max(1, len(df_features))

        tau = bundle.score_config.threshold_anomaly
        eps = bundle.score_config.boundary_epsilon

        results: list[dict[str, Any]] = []
        records = X_df.to_dict(orient="records")
        for idx, row_dict in enumerate(records):
            a_score = float(anomaly_scores[idx])
            r_score = float(risk_scores[idx])
            is_flagged = bool(a_score >= tau)
            is_uncertain = bool(abs(a_score - tau) <= eps)
            stat_dev = compute_statistical_deviations(
                row_dict, bundle.reference_stats, num_cols, top_k=6
            )
            pert: dict[str, Any] = {}
            if include_perturbation and (is_flagged or is_uncertain):
                pert = compute_local_perturbation_sensitivity(
                    preprocessor=bundle.preprocessor,
                    estimator=bundle.estimator,
                    feature_row=row_dict,
                    reference_stats=bundle.reference_stats,
                    numeric_cols=num_cols,
                    categorical_cols=cat_cols,
                    baseline_anomaly_score=a_score,
                    top_k=5,
                )
            results.append(
                {
                    "raw_anomaly_score": round(a_score, 6),
                    "composite_risk_score": round(r_score, 2),
                    "calibrated_probability": None,  # Unsupervised model: never misrepresented as probability
                    "is_flagged": is_flagged,
                    "is_uncertain_boundary": is_uncertain,
                    "inference_latency_ms": round(per_tx_ms, 4),
                    "statistical_deviations": stat_dev,
                    "perturbation_sensitivity": pert,
                }
            )
        return results


model_registry = ActiveModelRegistry()
