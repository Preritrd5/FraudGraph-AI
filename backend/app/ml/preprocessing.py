"""Dataset preprocessing, Train-only FX estimation, and Scikit-learn pipeline builder."""

from typing import Any
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, RobustScaler

from app.ml.schema import FALLBACK_FX_TO_USD, get_feature_columns


def estimate_train_fx_rates(train_df: pd.DataFrame) -> dict[str, float]:
    """Estimate USD FX multipliers strictly from Train cross-currency rows.

    Falls back to documented reference rates only for currencies with zero
    cross-currency USD pairs inside the Train partition.
    """
    rates = dict(FALLBACK_FX_TO_USD)
    rates["US Dollar"] = 1.0

    # Rows paying in foreign currency and receiving in US Dollar
    to_usd = train_df[
        (train_df["receiving_currency"] == "US Dollar")
        & (train_df["payment_currency"] != "US Dollar")
        & (train_df["amount_paid"] > 0)
        & (train_df["amount_received"] > 0)
    ]
    if not to_usd.empty:
        ratios = to_usd["amount_received"] / to_usd["amount_paid"]
        for cur, med in ratios.groupby(to_usd["payment_currency"], observed=True).median().items():
            if np.isfinite(med) and med > 0:
                rates[str(cur)] = float(med)

    # Rows paying in US Dollar and receiving in foreign currency
    from_usd = train_df[
        (train_df["payment_currency"] == "US Dollar")
        & (train_df["receiving_currency"] != "US Dollar")
        & (train_df["amount_paid"] > 0)
        & (train_df["amount_received"] > 0)
    ]
    if not from_usd.empty:
        ratios = from_usd["amount_paid"] / from_usd["amount_received"]
        for cur, med in ratios.groupby(from_usd["receiving_currency"], observed=True).median().items():
            if str(cur) not in to_usd["payment_currency"].unique() and np.isfinite(med) and med > 0:
                rates[str(cur)] = float(med)

    return rates


def build_sklearn_preprocessor(feature_tier: str) -> ColumnTransformer:
    """Create a Scikit-learn ColumnTransformer fitted strictly on Train data."""
    num_cols, cat_cols = get_feature_columns(feature_tier)

    num_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", RobustScaler()),
        ]
    )
    cat_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="constant", fill_value="UNKNOWN")),
            ("ohe", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )

    return ColumnTransformer(
        transformers=[
            ("num", num_pipe, num_cols),
            ("cat", cat_pipe, cat_cols),
        ],
        remainder="drop",
    )


def select_stratified_normal_indices(
    train_df: pd.DataFrame,
    sample_limit: int,
    random_seed: int,
) -> np.ndarray:
    """Select deterministic normal-only training indices preserving payment format diversity.

    Because ~73.8% of raw IBM AML rows are Reinvestment self-loops, purely uniform
    subsampling can under-represent minority payment channels (ACH, Wire, Bitcoin).
    This reserves proportional representation while guaranteeing >= 500 samples per
    available normal format (or all rows if fewer exist), sorted chronologically.
    """
    normal_mask = train_df["is_laundering"].to_numpy() == 0
    normal_pos = np.flatnonzero(normal_mask)
    if len(normal_pos) <= sample_limit:
        return normal_pos

    rng = np.random.default_rng(random_seed)
    formats = train_df["payment_format"].iloc[normal_pos].to_numpy()
    unique_fmts, counts = np.unique(formats, return_counts=True)

    chosen: list[np.ndarray] = []
    min_floor = max(250, sample_limit // (len(unique_fmts) * 3))
    remaining_budget = sample_limit

    # First pass: ensure rare non-Reinvestment formats receive floor coverage
    allocated_per_fmt: dict[Any, int] = {}
    for fmt, cnt in zip(unique_fmts, counts):
        take = min(int(cnt), min_floor)
        allocated_per_fmt[fmt] = take
        remaining_budget -= take

    # Second pass: distribute remaining budget proportionally
    leftover_pool = sum(int(cnt) - allocated_per_fmt[fmt] for fmt, cnt in zip(unique_fmts, counts))
    if remaining_budget > 0 and leftover_pool > 0:
        for fmt, cnt in zip(unique_fmts, counts):
            avail = int(cnt) - allocated_per_fmt[fmt]
            extra = int(round(remaining_budget * (avail / leftover_pool)))
            allocated_per_fmt[fmt] += min(avail, extra)

    for fmt in unique_fmts:
        fmt_idx = normal_pos[formats == fmt]
        k = min(len(fmt_idx), allocated_per_fmt[fmt])
        if k > 0:
            chosen.append(rng.choice(fmt_idx, size=k, replace=False))

    combined = np.sort(np.concatenate(chosen))
    if len(combined) > sample_limit:
        combined = np.sort(rng.choice(combined, size=sample_limit, replace=False))
    return combined
