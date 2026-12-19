"""Automated tests for schema integrity, temporal/target leakage prevention, ML training & XAI."""

from __future__ import annotations

from pathlib import Path
import sys
import tempfile

import numpy as np
import pandas as pd
import pytest
import sklearn
from sklearn.ensemble import IsolationForest
from sklearn.neighbors import LocalOutlierFactor
from sklearn.svm import OneClassSVM

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ml.features import CausalFeatureState
from app.ml.preprocessing import (
    build_sklearn_preprocessor,
    estimate_train_fx_rates,
    select_stratified_normal_indices,
)
from app.ml.registry import (
    TrainedModelBundle,
    load_verified_bundle,
    serialize_bundle_to_disk,
)
from app.ml.schema import (
    IBM_AML_RAW_HEADER,
    get_feature_columns,
    make_canonical_account,
    validate_raw_csv_header,
)
from app.ml.scorer import (
    ScoreMappingConfig,
    aggregate_account_risk,
    anomaly_to_composite_risk,
    decision_to_anomaly_score,
)
from app.ml.xai_foundations import (
    build_reference_statistics,
    compute_local_perturbation_sensitivity,
    compute_statistical_deviations,
)


def _make_synthetic_transactions(n_rows: int = 300, seed: int = 7) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    base_ts = 1661990400  # 2022-09-01 00:00:00 UTC
    rows = []
    state = CausalFeatureState()
    for i in range(n_rows):
        ts = base_ts + i * 300
        bank_f = f"0{1 + (i % 4)}"
        bank_t = f"0{1 + ((i + 1) % 4)}"
        acct_f = f"{bank_f}:ACC{i % 15}"
        acct_t = f"{bank_t}:ACC{(i * 3 + 1) % 15}"
        amt = float(np.exp(rng.normal(6.2, 0.5)))
        fmt = "Wire" if i % 5 == 0 else "ACH"
        cur = "US Dollar" if i % 4 != 0 else "Euro"
        feats = state.extract_and_update(
            ts_sec=ts,
            hour=(ts // 3600) % 24,
            dow=(ts // 86400) % 7,
            canonical_from=acct_f,
            canonical_to=acct_t,
            from_bank=bank_f,
            to_bank=bank_t,
            amount_paid=amt,
            payment_currency=cur,
            amount_received=amt,
            receiving_currency=cur,
            payment_format=fmt,
        )
        feats["is_laundering"] = 1 if i in (240, 260, 285) else 0
        feats["amount_paid"] = amt
        feats["amount_received"] = amt
        feats["payment_currency"] = cur
        feats["receiving_currency"] = cur
        rows.append(feats)
    return pd.DataFrame(rows)


def test_raw_header_validation_and_canonical_accounts() -> None:
    validate_raw_csv_header(IBM_AML_RAW_HEADER)
    with pytest.raises(ValueError, match="Expected at least 10 columns"):
        validate_raw_csv_header(["Wrong", "Header"])

    c1 = make_canonical_account("010", "8000F4580")
    c2 = make_canonical_account("012", "8000F4580")
    assert c1 != c2
    assert c1 == "010:8000F4580"


def test_target_labels_excluded_from_all_feature_tiers() -> None:
    for tier in ("tier1_tx", "tier2_behaviour", "tier3_graph"):
        num_cols, cat_cols = get_feature_columns(tier)
        all_cols = num_cols + cat_cols
        assert "is_laundering" not in all_cols
        assert "typology" not in all_cols
        assert "canonical_from" not in all_cols
        assert "canonical_to" not in all_cols


def test_strict_temporal_leakage_isolation() -> None:
    """Future rows (t >= ts_k) must have ZERO influence on causal features for row k."""
    state_short = CausalFeatureState()
    state_with_future = CausalFeatureState()

    history = [
        (1000, "010:A", "011:B", "010", "011", 500.0),
        (2000, "010:A", "012:C", "010", "012", 750.0),
        (3000, "010:A", "011:B", "010", "011", 1200.0),
    ]
    probe_row = (4000, "010:A", "013:D", "010", "013", 900.0)

    out_short = None
    for row in history + [probe_row]:
        ts, cf, ct, fb, tb, amt = row
        out_short = state_short.extract_and_update(
            ts_sec=ts, hour=1, dow=1, canonical_from=cf, canonical_to=ct,
            from_bank=fb, to_bank=tb, amount_paid=amt, payment_currency="US Dollar",
            amount_received=amt, receiving_currency="US Dollar", payment_format="ACH",
        )

    out_long = None
    for idx, row in enumerate(history + [probe_row]):
        ts, cf, ct, fb, tb, amt = row
        res = state_with_future.extract_and_update(
            ts_sec=ts, hour=1, dow=1, canonical_from=cf, canonical_to=ct,
            from_bank=fb, to_bank=tb, amount_paid=amt, payment_currency="US Dollar",
            amount_received=amt, receiving_currency="US Dollar", payment_format="ACH",
        )
        if idx == len(history):
            out_long = res

    # Compare BEFORE feeding extreme future transactions
    assert out_short == out_long

    # Now verify state only changes AFTER extraction: re-run fresh sequence + massive future rows AFTER probe
    state_future_after = CausalFeatureState()
    out_before_future = None
    for row in history + [probe_row]:
        ts, cf, ct, fb, tb, amt = row
        out_before_future = state_future_after.extract_and_update(
            ts_sec=ts, hour=1, dow=1, canonical_from=cf, canonical_to=ct,
            from_bank=fb, to_bank=tb, amount_paid=amt, payment_currency="US Dollar",
            amount_received=amt, receiving_currency="US Dollar", payment_format="ACH",
        )
    # Inject massive future fan-out transfers at t=9000..9050
    for k in range(25):
        state_future_after.extract_and_update(
            ts_sec=9000 + k, hour=5, dow=2, canonical_from="010:A", canonical_to=f"099:MULE{k}",
            from_bank="010", to_bank="099", amount_paid=999_999.0, payment_currency="US Dollar",
            amount_received=999_999.0, receiving_currency="US Dollar", payment_format="Wire",
        )
    assert out_before_future == out_short


def test_train_only_fx_and_stratified_normal_selection() -> None:
    df = _make_synthetic_transactions(200)
    # Inject illicit rows inside train slice; verify stratified selector strictly excludes them
    df.loc[[5, 15, 25], "is_laundering"] = 1
    fx = estimate_train_fx_rates(df)
    assert fx["US Dollar"] == 1.0
    idx = select_stratified_normal_indices(df, sample_limit=80, random_seed=42)
    assert len(idx) == 80
    assert int(df.iloc[idx]["is_laundering"].sum()) == 0
    assert np.all(np.diff(idx) >= 0)


def test_ocsvm_if_lof_scoring_bundle_verification_and_xai() -> None:
    df = _make_synthetic_transactions(260)
    num_cols, cat_cols = get_feature_columns("tier3_graph")
    cols = num_cols + cat_cols
    train_df = df.iloc[:180]
    train_norm = train_df[train_df["is_laundering"] == 0][cols]

    prep = build_sklearn_preprocessor("tier3_graph")
    X_train = prep.fit_transform(train_norm)

    # Normal point vs extreme outlier point
    normal_row = train_norm.iloc[[0]].copy()
    extreme_row = train_norm.iloc[[0]].copy()
    extreme_row["log_amount_paid_usd"] = 18.5
    extreme_row["sender_tx_count_24h"] = 450.0
    extreme_row["sender_hist_out_degree"] = 300.0

    X_eval = prep.transform(pd.concat([normal_row, extreme_row], ignore_index=True))

    for est in (
        OneClassSVM(kernel="rbf", nu=0.05, gamma="scale"),
        IsolationForest(n_estimators=100, random_state=42),
        LocalOutlierFactor(n_neighbors=15, novelty=True),
    ):
        est.fit(X_train)
        scores = decision_to_anomaly_score(est.decision_function(X_eval))
        assert scores[1] > scores[0], f"{type(est).__name__} failed anomaly score orientation"

    ocsvm = OneClassSVM(kernel="rbf", nu=0.05, gamma="scale").fit(X_train)
    val_scores = decision_to_anomaly_score(ocsvm.decision_function(X_train))
    cfg = ScoreMappingConfig(
        threshold_anomaly=float(np.percentile(val_scores, 95)),
        val_p50_anomaly=float(np.percentile(val_scores, 50)),
        val_p99_anomaly=float(np.percentile(val_scores, 99)),
    )
    risks = anomaly_to_composite_risk(decision_to_anomaly_score(ocsvm.decision_function(X_eval)), cfg)
    assert 0.0 <= risks[0] < risks[1] <= 100.0

    agg_risk, agg_tier = aggregate_account_risk([float(risks[1])], alert_count=2, graph_exposure_score=40.0)
    assert agg_risk >= 70.0 and agg_tier in ("High", "Critical")

    ref_stats = build_reference_statistics(train_norm, num_cols, cat_cols)
    stat_dev = compute_statistical_deviations(extreme_row.iloc[0].to_dict(), ref_stats, num_cols)
    assert stat_dev["method"] == "statistical_z_score"
    assert stat_dev["top_deviations"][0]["abs_z"] > 2.0

    pert = compute_local_perturbation_sensitivity(
        preprocessor=prep,
        estimator=ocsvm,
        feature_row=extreme_row.iloc[0].to_dict(),
        reference_stats=ref_stats,
        numeric_cols=num_cols,
        categorical_cols=cat_cols,
        baseline_anomaly_score=float(decision_to_anomaly_score(ocsvm.decision_function(X_eval))[1]),
    )
    assert pert["method"] == "local_median_perturbation"
    assert len(pert["top_contributions"]) > 0

    # SHA-256 verification before joblib deserialization
    bundle = TrainedModelBundle(
        version_tag="test-v1",
        algorithm="one_class_svm",
        feature_tier="tier3_graph",
        preprocessor=prep,
        estimator=ocsvm,
        numeric_cols=num_cols,
        categorical_cols=cat_cols,
        fx_table={"US Dollar": 1.0},
        median_hist_usd=500.0,
        median_interarrival_secs=300.0,
        reference_stats=ref_stats,
        score_config=cfg,
        sklearn_version=sklearn.__version__,
    )
    with tempfile.TemporaryDirectory() as tmpdir:
        out_path = Path(tmpdir) / "bundle.joblib"
        sha, size = serialize_bundle_to_disk(bundle, out_path)
        assert size > 0
        loaded = load_verified_bundle(local_path=out_path, storage_path=None, expected_sha256=sha)
        assert loaded.version_tag == "test-v1"

        with pytest.raises(ValueError, match="SHA-256 verification failed"):
            load_verified_bundle(
                local_path=out_path,
                storage_path=None,
                expected_sha256="0" * 64,
            )
