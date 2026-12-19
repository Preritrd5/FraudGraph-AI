# FraudGraph AI — Phase 5 Behavioural Feature Engineering Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Modules:** `backend/app/ml/features.py`, `backend/app/ml/schema.py`  
**Total Feature Dimensions:** `2` Categorical + `10` Tier 1 Numeric + `14` Tier 2 Behavioural Numeric = `26` features before Tier 3 Graph features

---

## 1. Incremental $O(1)$ Amortized Streaming State Engine

Scanning the complete historical transaction ledger for every incoming transaction fails $O(N^2)$ scaling on `5,078,345` rows. `backend/app/ml/features.py` implements an incremental causal state pass using monotonic `collections.deque` sliding windows (`1h`, `24h`, `7d`) and running Welford online variance statistics per canonical account:
- Every transaction extracts its features strictly **before** updating sender/receiver account accumulators (`extract-before-update` causal ordering).
- Window pruning runs in amortized $O(1)$ per record via head `popleft()` once timestamps age past `ts - window_secs`, enabling full `5.078M` matrix build (including Tier 1–3) in `1,160.97` seconds.

---

## 2. Tier 1 — Transaction-Level Feature Catalog

| Feature Name | Type | Mathematical Definition & Purpose |
|---|---|---|
| `payment_format` | Categorical (`OHE`) | Rail type (`ACH`, `Bitcoin`, `Cash`, `Cheque`, `Credit Card`, `Reinvestment`, `Wire`) |
| `payment_currency_bucket` | Categorical (`OHE`) | Top-10 frequent currencies (`US Dollar`, `Euro`, `Yuan`, `Rupee`, `Yen`, `UK Pound`, `Swiss Franc`, `Canadian Dollar`, `Australian Dollar`, `Bitcoin`) or `OTHER` |
| `log_amount_paid_usd` | Numeric | $\ln(1 + \text{amount\_paid} \times \text{FX}_{\text{pay}})$ |
| `log_amount_recv_usd` | Numeric | $\ln(1 + \text{amount\_received} \times \text{FX}_{\text{recv}})$ |
| `fx_conversion_gap_ratio` | Numeric | Relative discrepancy between USD-converted paid and received amounts |
| `is_self_loop` | Binary (`0/1`) | `1` when canonical sender equals canonical receiver |
| `is_cross_bank` | Binary (`0/1`) | `1` when `from_bank_code != to_bank_code` |
| `is_cross_currency` | Binary (`0/1`) | `1` when `payment_currency != receiving_currency` |
| `hour_sin`, `hour_cos` | Numeric (`[-1, 1]`) | Cyclical encoding of UTC hour of day |
| `dow_sin`, `dow_cos` | Numeric (`[-1, 1]`) | Cyclical encoding of day of week |

---

## 3. Tier 2 — Causal Behavioural Feature Catalog (`TIER2_BEHAVIOUR_NUMERIC`)

| Feature Name | Window | Cold-Start / Missing Handling | Leakage Guard & Analytical Role |
|---|---|---|---|
| `sender_is_cold_start` | Lifetime | `1.0` when `sender_hist_count == 0`, else `0.0` | Explicit cold-start indicator separating missing history from zero activity |
| `sender_tx_count_1h` | `3,600s` | `0.0` on first transaction | Burst velocity indicator (smurfing / automated fan-out) |
| `sender_tx_count_24h` | `86,400s` | `0.0` on first transaction | Daily outbound transaction cadence |
| `sender_tx_count_7d` | `604,800s` | `0.0` on first transaction | Weekly outbound baseline activity |
| `sender_amt_sum_24h_log` | `86,400s` | `0.0` on cold start | $\ln(1 + \sum \text{USD}_{24\text{h}})$; tracks cumulative daily dollar outflow |
| `sender_amt_mean_hist_log` | Expanding prior | Falls back to Train `median_hist_usd` (`979.2721`) | Account spending norm prior to current transfer |
| `sender_amt_zscore_hist` | Expanding prior | `0.0` when prior count `< 2` | Normalized dollar magnitude deviation against sender Welford mean/std |
| `sender_amt_ratio_to_hist_log` | Expanding prior | Falls back to Train `median_hist_usd` | Log ratio of current payment vs historical sender baseline |
| `sender_secs_since_last_tx_log` | Previous tx | Uses Train `median_interarrival_secs` (`60.0s`) on cold start | $\ln(1 + \Delta t)$; flags dormant account re-awakening or rapid burst cadence |
| `receiver_tx_count_24h` | `86,400s` | `0.0` on cold start | Incoming collector bursts (`FAN-IN` / funnel indicator) |
| `sender_unique_receivers_7d` | `604,800s` | `0.0` on cold start | Unique counterparty fan-out width over 7-day rolling deque |
| `is_new_counterparty` | Lifetime prior | `1.0` if `(sender, receiver)` pair never observed before | Novel counterparty relationship flag |
| `sender_format_novelty` | Lifetime prior | `0.0` on cold start; `1.0` on unseen payment format | Channel/rail shift anomaly indicator |
| `sender_currency_novelty` | Lifetime prior | `0.0` on cold start; `1.0` on unseen currency | Currency shift anomaly indicator |

All `14` behavioural columns use exclusively strict causal statistics strictly preceding `causal_order_index`.
