"""Phase 8 Scientific XAI, Model Sensitivity, Case Lifecycle & PDF Report Verification Tests."""

from __future__ import annotations

import io
import os
import sys

import numpy as np
import pandas as pd
import pytest
from pypdf import PdfReader
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import OneClassSVM

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.api.v1.cases import ALLOWED_CASE_TRANSITIONS
from app.ml.schema import get_feature_columns
from app.ml.xai_foundations import (
    build_reference_statistics,
    compute_behavioural_explanation,
    compute_local_perturbation_sensitivity,
    compute_single_tx_kernel_shap,
    compute_statistical_deviations,
)
from app.services.report_pdf import render_investigation_pdf_bytes


def _synthetic_trained_ocsvm():
    rng = np.random.default_rng(7)
    num_cols, cat_cols = get_feature_columns("tier1_tx")
    all_cols = num_cols + cat_cols
    rows = []
    for _ in range(80):
        rows.append(
            {
                "log_amount_paid_usd": float(rng.normal(6.5, 0.8)),
                "log_amount_recv_usd": float(rng.normal(6.5, 0.8)),
                "fx_conversion_gap_ratio": float(abs(rng.normal(0.01, 0.01))),
                "is_self_loop": 0.0,
                "is_cross_bank": 1.0,
                "is_cross_currency": 0.0,
                "hour_sin": float(rng.uniform(-1, 1)),
                "hour_cos": float(rng.uniform(-1, 1)),
                "dow_sin": float(rng.uniform(-1, 1)),
                "dow_cos": float(rng.uniform(-1, 1)),
                "payment_format": "Cheque",
                "payment_currency_bucket": "US Dollar",
            }
        )
    df = pd.DataFrame(rows, columns=all_cols)
    pre = ColumnTransformer(
        [
            ("num", StandardScaler(), num_cols),
            ("cat", OneHotEncoder(handle_unknown="ignore"), cat_cols),
        ]
    )
    X = pre.fit_transform(df)
    est = OneClassSVM(kernel="rbf", nu=0.05, gamma="scale")
    est.fit(X)
    ref = build_reference_statistics(df, num_cols, cat_cols)
    return df, num_cols, cat_cols, pre, est, ref


def test_statistical_deviations_handles_cold_start_and_zero_variance() -> None:
    df, num_cols, cat_cols, _, _, ref = _synthetic_trained_ocsvm()
    behav_num, _ = get_feature_columns("tier2_behaviour")
    # Extend reference with zero-variance + behavioral cols
    ref_ext = dict(ref)
    ref_ext["numeric"] = dict(ref["numeric"])
    ref_ext["numeric"]["sender_is_cold_start"] = {"mean": 0.0, "std": 1e-4, "raw_std": 0.0, "p50": 0.0, "p75": 0.0, "p25": 0.0, "p95": 0.0, "iqr": 0.0, "n": 80}
    ref_ext["numeric"]["sender_amt_mean_hist_log"] = {"mean": 6.5, "std": 0.8, "raw_std": 0.8, "p50": 6.5, "p75": 7.0, "p25": 6.0, "p95": 8.0, "iqr": 1.0, "n": 80}

    row = dict(df.iloc[0])
    row["log_amount_paid_usd"] = 14.5
    row["sender_is_cold_start"] = 1.0
    row["sender_amt_mean_hist_log"] = 6.5

    out = compute_statistical_deviations(row, ref_ext, ["log_amount_paid_usd", "sender_is_cold_start", "sender_amt_mean_hist_log"], top_k=5)
    assert out["cold_start_account"] is True
    by_feat = {d["feature"]: d for d in out["top_deviations"]}
    assert by_feat["sender_is_cold_start"]["data_availability"] == "zero_variance_reference"
    assert by_feat["sender_amt_mean_hist_log"]["data_availability"] == "cold_start_prior_fallback"
    assert by_feat["log_amount_paid_usd"]["z_score"] > 5.0
    assert by_feat["log_amount_paid_usd"]["unit"] == "log1p(USD)"


def test_ocsvm_sensitivity_and_kernel_shap_reproducibility() -> None:
    df, num_cols, cat_cols, pre, est, ref = _synthetic_trained_ocsvm()
    anomalous = dict(df.iloc[0])
    anomalous["log_amount_paid_usd"] = 16.0
    anomalous["is_cross_currency"] = 1.0

    X_anom = pre.transform(pd.DataFrame([anomalous], columns=num_cols + cat_cols))
    base_score = float(-est.decision_function(X_anom)[0])

    sens1 = compute_local_perturbation_sensitivity(
        preprocessor=pre,
        estimator=est,
        feature_row=anomalous,
        reference_stats=ref,
        numeric_cols=num_cols,
        categorical_cols=cat_cols,
        baseline_anomaly_score=base_score,
        top_k=6,
    )
    sens2 = compute_local_perturbation_sensitivity(
        preprocessor=pre,
        estimator=est,
        feature_row=anomalous,
        reference_stats=ref,
        numeric_cols=num_cols,
        categorical_cols=cat_cols,
        baseline_anomaly_score=base_score,
        top_k=6,
    )
    assert sens1["top_contributions"][0]["feature"] == sens2["top_contributions"][0]["feature"]
    assert sens1["top_contributions"][0]["anomaly_delta_vs_median"] == sens2["top_contributions"][0]["anomaly_delta_vs_median"]
    assert len(sens1["grouped_sensitivities"]) >= 1

    shap_out = compute_single_tx_kernel_shap(
        preprocessor=pre,
        estimator=est,
        feature_row=anomalous,
        reference_stats=ref,
        numeric_cols=num_cols,
        categorical_cols=cat_cols,
        nsamples=40,
    )
    assert shap_out["available"] is True
    assert shap_out["method"] == "KernelExplainer"
    assert len(shap_out["top_attributions"]) >= 3


def test_behavioural_explanation_never_claims_account_takeover_without_auth_telemetry() -> None:
    beh = compute_behavioural_explanation(
        {
            "sender_is_cold_start": 0.0,
            "sender_tx_count_1h": 9.0,
            "sender_tx_count_24h": 15.0,
            "sender_unique_receivers_7d": 7.0,
            "sender_amt_mean_hist_log": 6.2,
            "sender_amt_zscore_hist": 3.4,
            "log_amount_paid_usd": 11.1,
            "is_new_counterparty": 1.0,
            "sender_format_novelty": 1.0,
            "sender_currency_novelty": 0.0,
        }
    )
    assert "account_takeover_limitation" in beh
    assert "lacks device, IP" in beh["account_takeover_limitation"]
    assert len(beh["findings"]) == 4


def test_case_lifecycle_transition_matrix() -> None:
    assert "under_investigation" in ALLOWED_CASE_TRANSITIONS["open"]
    assert "closed_confirmed" in ALLOWED_CASE_TRANSITIONS["in_review"]
    assert "under_investigation" in ALLOWED_CASE_TRANSITIONS["closed_confirmed"]
    assert "resolved" not in ALLOWED_CASE_TRANSITIONS["archived"]


def test_pdf_investigation_report_renders_valid_multi_page_document() -> None:
    dossier = {
        "report_meta": {
            "report_id": "11111111-1111-1111-1111-111111111111",
            "report_version": 1,
            "generated_at": "2026-12-16 05:20:00 UTC",
            "generated_by_email": "analyst@fraudgraph.local",
            "format": "pdf",
        },
        "scope": {
            "dataset_name": "HI-Small (hi_small_v1)",
            "model_versions": "one_class_svm-tier3_graph-n25000",
        },
        "case": {
            "id": "22222222-2222-2222-2222-222222222222",
            "case_number": "FG-20261216-TEST01",
            "title": "Test Multi-Page AML Dossier",
            "status": "under_investigation",
            "priority": "High",
            "created_at": "2026-12-16T05:00:00Z",
            "primary_account_canonical": "001:8000A",
            "objective": "Verify PDF report text and charts render cleanly without overlap.",
            "description": "Verification fixture dossier.",
        },
        "alerts": [],
        "accounts": [
            {
                "canonical_account_id": "001:8000A",
                "bank_code": "001",
                "account_risk_score": 88.4,
                "risk_tier": "Critical",
                "flagged_tx_count": 3,
                "total_amount_usd": 45120.5,
            }
        ],
        "transactions": [
            {
                "tx_timestamp": "2022-09-12T10:15:00Z",
                "canonical_from": "001:8000A",
                "canonical_to": "002:9000B",
                "amount_paid": 22500.0,
                "payment_currency": "US Dollar",
                "payment_format": "Wire",
                "raw_anomaly_score": 1.8421,
                "composite_risk_score": 88.4,
            }
        ],
        "explanations": [
            {
                "statistical_evidence": {
                    "top_deviations": [
                        {"feature": "log_amount_paid_usd", "z_score": 3.45},
                        {"feature": "sender_tx_count_1h", "z_score": 2.11},
                    ]
                },
                "model_sensitivity_evidence": {
                    "top_contributions": [
                        {"feature": "log_amount_paid_usd", "anomaly_delta_vs_median": 0.912},
                        {"feature": "sender_tx_count_1h", "anomaly_delta_vs_median": 0.441},
                    ]
                },
                "graph_evidence": {
                    "graph_scope": "1-hop causal neighborhood around 001:8000A",
                    "historical_snapshot_timestamp": "2022-09-12T10:15:00Z",
                    "visible_nodes": 5,
                    "visible_edges": 4,
                    "truncated": False,
                    "limitations": "Structural context only.",
                },
            }
        ],
        "reviews": [{"created_at": "2026-12-16T05:10:00Z", "verdict": "suspicious_further_investigation", "alert_id": "aaaa1111", "rationale": "Elevated burst velocity."}],
        "evidence": [{"id": "bbbb2222", "evidence_type": "model_explanation", "reference_id": "tx-1", "model_version": "EXP-C", "caption": "Attached XAI evidence."}],
        "notes": [{"created_at": "2026-12-16T05:12:00Z", "content_markdown": "Confirmed structural fan-out indicators warrant extended review."}],
        "timeline": [{"created_at": "2026-12-16T05:00:00Z", "event_type": "case_created", "summary": "Case opened."}],
    }
    pdf_bytes, sha = render_investigation_pdf_bytes(dossier)
    assert len(sha) == 64
    assert pdf_bytes.startswith(b"%PDF")
    reader = PdfReader(io.BytesIO(pdf_bytes))
    assert len(reader.pages) >= 2
    full_text = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert "FG-20261216-TEST01" in full_text
    assert "not establish proof of fraud" in full_text
    assert "Confirmed structural fan-out indicators" in full_text
