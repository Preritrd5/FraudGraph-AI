"""Anomaly scoring orientation, validation threshold mapping, and account risk aggregation."""

from dataclasses import dataclass
import numpy as np


@dataclass(frozen=True)
class ScoreMappingConfig:
    """Persisted scoring parameters derived strictly from Validation data."""

    threshold_anomaly: float  # Application anomaly score threshold (higher = more anomalous)
    val_p50_anomaly: float    # Median validation normal anomaly score
    val_p99_anomaly: float    # 99th percentile validation anomaly score
    boundary_epsilon: float = 0.05


def decision_to_anomaly_score(decision_values: np.ndarray) -> np.ndarray:
    """Convert Scikit-learn decision_function output so HIGHER = STRONGER ANOMALY.

    In Scikit-learn OneClassSVM, IsolationForest, and LocalOutlierFactor(novelty=True),
    negative decision_function values indicate outliers/anomalies and positive values
    indicate inliers. Inverting (-decision_function) establishes a uniform convention
    where larger positive scores indicate stronger anomaly evidence.
    """
    return -np.asarray(decision_values, dtype=np.float64)


def anomaly_to_composite_risk(
    anomaly_scores: np.ndarray,
    cfg: ScoreMappingConfig,
) -> np.ndarray:
    """Map unbounded anomaly scores onto an operational 0-100 triage scale.

    - Scores below val_p50 map smoothly into [0, 20].
    - Scores from val_p50 to threshold_anomaly map into [20, 70].
    - Scores from threshold_anomaly to max(val_p99, threshold + 0.5) map into [70, 100].

    Explicitly NOT a calibrated fraud probability.
    """
    scores = np.asarray(anomaly_scores, dtype=np.float64)
    p50 = float(cfg.val_p50_anomaly)
    tau = max(float(cfg.threshold_anomaly), p50 + 1e-4)
    upper = max(float(cfg.val_p99_anomaly), tau + 0.5)

    risk = np.empty_like(scores, dtype=np.float64)
    low_mask = scores <= p50
    mid_mask = (~low_mask) & (scores <= tau)
    high_mask = scores > tau

    # Low band [0, 20]
    low_span = max(abs(p50), 1.0)
    risk[low_mask] = np.clip(20.0 * (1.0 - (p50 - scores[low_mask]) / (2.0 * low_span)), 0.0, 20.0)

    # Mid band [20, 70]
    risk[mid_mask] = 20.0 + 50.0 * (scores[mid_mask] - p50) / (tau - p50)

    # High/Critical band [70, 100]
    risk[high_mask] = np.clip(70.0 + 30.0 * (scores[high_mask] - tau) / (upper - tau), 70.0, 100.0)
    return np.round(np.clip(risk, 0.0, 100.0), 2)


def risk_tier_from_score(risk_score: float) -> str:
    if risk_score >= 85.0:
        return "Critical"
    if risk_score >= 70.0:
        return "High"
    if risk_score >= 40.0:
        return "Medium"
    return "Low"


def aggregate_account_risk(
    tx_risk_scores: list[float],
    alert_count: int,
    graph_exposure_score: float,
) -> tuple[float, str]:
    """Transparent account risk aggregation requiring genuine transaction evidence."""
    if not tx_risk_scores:
        return 0.0, "Low"
    sorted_desc = sorted(tx_risk_scores, reverse=True)
    max_r = sorted_desc[0]
    top3_mean = float(np.mean(sorted_desc[:3]))
    alert_factor = min(100.0, alert_count * 25.0)
    exposure = float(np.clip(graph_exposure_score, 0.0, 100.0))

    agg = 0.45 * max_r + 0.30 * top3_mean + 0.15 * alert_factor + 0.10 * exposure
    agg = round(float(np.clip(agg, 0.0, 100.0)), 2)
    return agg, risk_tier_from_score(agg)
