# FraudGraph AI — Feature Engineering Specification

**Document ID:** `FG-P2-DOC-06`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  

> [!IMPORTANT]
> Every feature below relies **exclusively** on columns verified present in IBM `HI-Small_Trans.csv` (`Timestamp`, `From Bank`, `Account`, `To Bank`, `Account.1`, `Amount Received`, `Receiving Currency`, `Amount Paid`, `Payment Currency`, `Payment Format`) and computes historical statistics **strictly prior to the transaction's causal position** ($< t$ / prior ordered events) to guarantee **zero temporal or target leakage**.

---

## 1. Tier 1 — Transaction-Level Features (Model A Baseline)

| Feature Name | Definition & Computation | Input Attributes | Window | Missing / Cold-Start Handling | Compute Cost | Leakage Prevention | Analytical Purpose |
|---|---|---|---|---|---|---|---|
| `log_amount_paid_usd` | $\ln(1 + \text{amount\_paid\_usd})$ using train-fitted FX table | `Amount Paid`, `Payment Currency` | Current tx | Assert $>0$; unknown currency uses fallback FX + flag | $\mathcal{O}(1)$ | FX rates fitted on Train split only | Scale-invariant transfer size |
| `log_amount_recv_usd` | $\ln(1 + \text{amount\_received\_usd})$ | `Amount Received`, `Receiving Currency` | Current tx | Same as above | $\mathcal{O}(1)$ | Train-only FX table | Detect split/asymmetric value |
| `fx_conversion_gap_ratio` | $(\text{recv\_usd} - \text{paid\_usd}) / \max(\text{paid\_usd}, 10^{-6})$ | Normalized amounts | Current tx | Clipped to `[-1, 10]` | $\mathcal{O}(1)$ | Train-only FX | Detect anomalous FX/fee discrepancies |
| `is_self_loop` | `1` if `canonical_from == canonical_to` else `0` | Canonical IDs | Current tx | Exact boolean | $\mathcal{O}(1)$ | Current tx only | Separates `Reinvestment` self-loops (73.8% of sample) |
| `is_cross_bank` | `1` if `from_bank != to_bank` else `0` | `From Bank`, `To Bank` | Current tx | Exact boolean | $\mathcal{O}(1)$ | Current tx only | Cross-institution layering signal |
| `is_cross_currency` | `1` if `payment_currency != receiving_currency` else `0` | Currencies | Current tx | Exact boolean | $\mathcal{O}(1)$ | Current tx only | FX conversion complexity indicator |
| `hour_sin`, `hour_cos` | $\sin(2\pi h/24),\; \cos(2\pi h/24)$ | `Timestamp` | Current tx | Validated timestamp | $\mathcal{O}(1)$ | Current tx only | Cyclical time-of-day pattern |
| `dow_sin`, `dow_cos` | $\sin(2\pi d/7),\; \cos(2\pi d/7)$ | `Timestamp` | Current tx | Validated timestamp | $\mathcal{O}(1)$ | Current tx only | Weekday vs. weekend cadence |
| `payment_format_ohe_*` | One-Hot Encoding of `Payment Format` (`ACH`, `Wire`, `Cheque`, `Credit Card`, `Cash`, `Bitcoin`, `Reinvestment`) | `Payment Format` | Current tx | `handle_unknown='ignore'` | $\mathcal{O}(1)$ | Categories fitted on Train | Separates `ACH`/`Wire`/`Bitcoin` risk profiles |
| `payment_currency_top_ohe_*` | One-Hot of top currencies + `'OTHER'` bucket | `Payment Currency` | Current tx | Train frequency threshold | $\mathcal{O}(1)$ | Fitted on Train | Captures currency-rail rarity |

---

## 2. Tier 2 — Causal Account Behavioural Features (Model B)

All Tier 2 features are maintained per canonical account via ordered streaming state / causal rolling windows over strictly prior transactions.

| Feature Name | Definition & Computation | Input Attributes | Historical Window | Missing / Cold-Start | Compute Cost | Leakage Prevention | Analytical Purpose |
|---|---|---|---|---|---|---|---|
| `sender_is_cold_start` | `1` if sender has 0 prior outbound txs else `0` | `canonical_from`, ordered index | All prior $(< \text{tx})$ | Default `1` on first sight | $\mathcal{O}(1)$ state | Strictly prior count | Separates new accounts from established baselines |
| `sender_tx_count_1h` | Count of sender's outbound txs in `[t - 1h, t)` | `canonical_from`, `Timestamp` | Rolling 1 hour | `0` if none | $\mathcal{O}(1)$ deque | Strictly `< t` (same-minute prior rows only) | Short-term burst / smurfing velocity |
| `sender_tx_count_24h` | Count of sender's outbound txs in `[t - 24h, t)` | `canonical_from`, `Timestamp` | Rolling 24 hours | `0` | $\mathcal{O}(1)$ deque | Strictly `< t` | Daily activity spike |
| `sender_tx_count_7d` | Count of sender's outbound txs in `[t - 7d, t)` | `canonical_from`, `Timestamp` | Rolling 7 days | `0` | $\mathcal{O}(1)$ deque | Strictly `< t` | Weekly activity baseline |
| `sender_amt_sum_24h_log` | $\ln(1 + \sum \text{paid\_usd}_{24h})$ | `canonical_from`, `amount_paid_usd` | Rolling 24 hours | `0.0` | $\mathcal{O}(1)$ deque | Strictly `< t` | Cumulative daily outflow volume |
| `sender_amt_mean_hist_log` | $\ln(1 + \mu_{\text{hist}}(\text{paid\_usd}))$ via Welford running stats | `canonical_from`, `amount_paid_usd` | Expanding prior | Global normal train median if cold start | $\mathcal{O}(1)$ Welford | Updated *after* scoring tx | Long-run account spending baseline |
| `sender_amt_zscore_hist` | $(\ln(1+x) - \mu_{\text{log\_hist}}) / \max(\sigma_{\text{log\_hist}}, 0.25)$ | `amount_paid_usd`, Welford state | Expanding prior | `0.0` when prior count `< 2` | $\mathcal{O}(1)$ | Updated *after* scoring tx | Personalized amount anomaly (`FR-A10`) |
| `sender_amt_ratio_to_hist` | $\text{amount\_paid\_usd} / \max(\mu_{\text{hist}}, 1.0)$ (log-compressed) | `amount_paid_usd`, prior mean | Expanding prior | `1.0` ($\log=0$) if cold start | $\mathcal{O}(1)$ | Updated *after* scoring tx | Detects sudden 10x–100x transfer jumps |
| `sender_secs_since_last_tx` | $\ln(1 + \Delta t_{\text{seconds}})$ since previous sender tx | `canonical_from`, `Timestamp` | Prior tx | Train median + `is_cold_start` mask | $\mathcal{O}(1)$ | Strictly prior tx | Inter-arrival burst detection |
| `receiver_tx_count_24h` | Count of inbound txs to receiver in `[t - 24h, t)` | `canonical_to`, `Timestamp` | Rolling 24 hours | `0` | $\mathcal{O}(1)$ deque | Strictly `< t` | Fan-in / mule aggregation signal |
| `sender_unique_receivers_7d` | Unique non-self counterparties paid by sender in `[t - 7d, t)` | `canonical_from`, `canonical_to` | Rolling 7 days | `0` | $\mathcal{O}(1)$ ref-counted map | Strictly `< t` | Fan-out / scatter dispersion |
| `is_new_counterparty` | `1` if `canonical_to` never previously received from `canonical_from` | Pair `(from, to)` | Expanding prior | `1` on first pair interaction | $\mathcal{O}(1)$ bloom/set | Updated *after* scoring tx | Counterparty novelty indicator |
| `sender_format_novelty` | `1 - (prior_count_of_this_format / max(prior_total, 1))` | `canonical_from`, `Payment Format` | Expanding prior | `1.0` if cold start | $\mathcal{O}(1)$ counter | Updated *after* scoring tx | Sudden channel switch (ATO proxy `FR-A09`) |
| `sender_currency_novelty` | `1 - (prior_count_of_this_currency / max(prior_total, 1))` | `canonical_from`, `Payment Currency` | Expanding prior | `1.0` if cold start | $\mathcal{O}(1)$ counter | Updated *after* scoring tx | Unfamiliar currency shift (`FR-A09`) |
| `sender_hist_anomaly_ewma` | Optional exponentially weighted moving average of **prior** scored anomaly magnitudes (strictly prior txs, never future) | Prior model scores | Expanding prior | `0.0` (neutral) | $\mathcal{O}(1)$ | Updated *after* scoring tx; **excluded from offline Model B training if model-dependent to prevent circularity; used in operational Account Risk & replay tracking** | Historical account risk drift |

---

## 3. Tier 3 — Causal Graph-Based Features (Model C)

Computed over **inter-account directed edges (`is_self_loop == 0`)** maintained causally via incremental state and periodic causal snapshots (`FR-B06`, `FR-B11`).

| Feature Name | Definition & Computation | Input Attributes | Historical Window | Missing / Cold-Start | Compute Cost | Leakage Prevention | Analytical Purpose |
|---|---|---|---|---|---|---|---|
| `sender_hist_out_degree` | Number of distinct prior outbound counterparties of sender | Directed edges `< t` | Rolling 7d / Expanding prior | `0` | $\mathcal{O}(1)$ incremental | Strictly prior edges | Hub / scatter-source role |
| `sender_hist_in_degree` | Number of distinct prior inbound counterparties to sender | Directed edges `< t` | Rolling 7d / Expanding prior | `0` | $\mathcal{O}(1)$ incremental | Strictly prior edges | Pass-through / layering intermediary check |
| `receiver_hist_in_degree` | Number of distinct prior senders to receiver | Directed edges `< t` | Rolling 7d / Expanding prior | `0` | $\mathcal{O}(1)$ incremental | Strictly prior edges | Fan-in / collector mule role |
| `receiver_hist_out_degree` | Number of distinct prior receivers from receiver | Directed edges `< t` | Rolling 7d / Expanding prior | `0` | $\mathcal{O}(1)$ incremental | Strictly prior edges | Layering hub check |
| `sender_net_flow_imbalance` | $(\text{in\_usd} - \text{out\_usd}) / (\text{in\_usd} + \text{out\_usd} + 1)$ | Prior node flow totals | Rolling 7d | `0.0` | $\mathcal{O}(1)$ | Strictly prior flows | Rapid pass-through vs. pure sink/source |
| `pair_reciprocity_flag` | `1` if reverse edge `(to -> from)` occurred prior to $t$ | Pair `(to, from)` | Rolling 7d / Expanding | `0` | $\mathcal{O}(1)$ hash lookup | Strictly prior edges | Direct 2-hop round-tripping / ping-pong |
| `shared_1hop_counterparties` | $|N_{\text{prior}}(\text{from}) \cap N_{\text{prior}}(\text{to})|$ | Neighbor sets | Rolling 7d | `0` | $\mathcal{O}(\min(\deg_u, \deg_v))$ | Strictly prior neighbor sets | Triangle / 3-hop cycle & scatter-gather motif |
| `sender_ego_density_approx` | Local clustering / triangle density proxy in sender's prior 1-hop neighborhood | Prior 1-hop subgraph | Causal snapshot (e.g., prior 1h/6h bucket) | `0.0` | $\mathcal{O}(d^2)$ capped at $d \le 50$ | Snapshot timestamp $< t$ | Dense mule-ring connectivity |
| `sender_pagerank_snapshot` | NetworkX PageRank from **most recent completed prior temporal snapshot** | Snapshot `DiGraph` | Completed causal bucket (e.g. 6h) | `0.0` (isolated) | Amortized across batch | Snapshot strictly $< \text{tx\_bucket}$ | Global structural prominence |
| `receiver_pagerank_snapshot` | Receiver PageRank from prior completed snapshot | Snapshot `DiGraph` | Completed causal bucket | `0.0` | Amortized | Snapshot strictly $< \text{tx\_bucket}$ | Collector prominence |
| `same_community_snapshot` | `1` if sender & receiver share community ID in prior completed snapshot | Snapshot Louvain partition | Completed causal bucket | `0` | $\mathcal{O}(1)$ lookup | Snapshot strictly $< \text{tx\_bucket}$ | Intra-cluster coordinated laundering transfer |
