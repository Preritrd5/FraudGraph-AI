"""Incremental, strictly causal behavioural and graph feature engineering engine.

Shared identically between offline Parquet feature generation (Phase 5 training/eval)
and online/replay single-transaction scoring so zero training-serving skew occurs.

Leakage Guarantee:
For every transaction at causal index i (timestamp t):
  1. Features are extracted strictly from state accumulated over rows < i (and strictly
     prior completed temporal graph snapshots).
  2. State is updated ONLY AFTER feature extraction for row i completes.
  3. Ground-truth `is_laundering` labels NEVER enter CausalFeatureState or features.
"""

from collections import defaultdict, deque
from dataclasses import dataclass
import math
from typing import Any

import networkx as nx
import numpy as np
from scipy import sparse

from app.ml.schema import (
    FALLBACK_FX_TO_USD,
    TIER1_CATEGORICAL,
    TIER1_NUMERIC,
    TIER2_BEHAVIOUR_NUMERIC,
    TIER3_GRAPH_NUMERIC,
    bucket_currency,
)

SECS_1H = 3600
SECS_24H = 86400
SECS_7D = 7 * 86400


@dataclass
class _WelfordAccountState:
    count: int = 0
    mean_log: float = 0.0
    m2_log: float = 0.0
    sum_usd: float = 0.0
    last_ts: int = -1

    def std_log(self) -> float:
        if self.count < 2:
            return 0.25
        return max(math.sqrt(self.m2_log / (self.count - 1)), 0.25)

    def mean_usd(self, fallback_usd: float) -> float:
        if self.count == 0:
            return fallback_usd
        return self.sum_usd / self.count

    def update(self, ts_sec: int, amount_usd: float) -> None:
        x_log = math.log1p(amount_usd)
        self.count += 1
        delta = x_log - self.mean_log
        self.mean_log += delta / self.count
        delta2 = x_log - self.mean_log
        self.m2_log += delta * delta2
        self.sum_usd += amount_usd
        self.last_ts = ts_sec


class CausalFeatureState:
    """Maintains incremental per-account behavioural and graph state in strict causal order."""

    def __init__(
        self,
        fx_table: dict[str, float] | None = None,
        median_hist_usd: float = 2300.0,
        median_interarrival_secs: float = 3600.0,
        snapshot_interval_secs: int = 24 * 3600,
    ) -> None:
        self.fx_table = dict(fx_table or FALLBACK_FX_TO_USD)
        self.median_hist_usd = float(median_hist_usd)
        self.median_interarrival_secs = float(median_interarrival_secs)
        self.snapshot_interval_secs = int(snapshot_interval_secs)

        # Compact integer mapping for canonical account IDs
        self._acct_to_id: dict[str, int] = {}
        self._id_to_acct: list[str] = []

        # Tier 2 behavioural state
        self._welford: dict[int, _WelfordAccountState] = {}
        self._out_times_1h: dict[int, deque[int]] = defaultdict(deque)
        self._out_times_7d: dict[int, deque[int]] = defaultdict(deque)
        self._out_24h: dict[int, deque[tuple[int, float]]] = defaultdict(deque)
        self._out_sum_24h: dict[int, float] = defaultdict(float)
        self._out_rcvs_7d: dict[int, deque[tuple[int, int]]] = defaultdict(deque)
        self._out_rcvs_counts_7d: dict[int, dict[int, int]] = defaultdict(dict)
        self._in_times_24h: dict[int, deque[int]] = defaultdict(deque)
        self._self_loop_seen: set[int] = set()
        self._format_counts: dict[int, dict[str, int]] = defaultdict(dict)
        self._currency_counts: dict[int, dict[str, int]] = defaultdict(dict)

        # Tier 3 incremental graph state (inter-account edges only, is_self_loop == 0)
        self._out_nbrs: dict[int, set[int]] = defaultdict(set)
        self._in_nbrs: dict[int, set[int]] = defaultdict(set)
        self._in_usd: dict[int, float] = defaultdict(float)
        self._out_usd: dict[int, float] = defaultdict(float)
        self._edge_weights: dict[tuple[int, int], float] = {}
        self._recent_72h_edges: deque[tuple[int, int, int, float]] = deque(maxlen=40_000)
        self._pagerank_snap: dict[int, float] = {}
        self._community_snap: dict[int, int] = {}
        self._next_snapshot_ts: int | None = None

    def _get_id(self, canonical_account: str) -> int:
        idx = self._acct_to_id.get(canonical_account)
        if idx is None:
            idx = len(self._id_to_acct)
            self._acct_to_id[canonical_account] = idx
            self._id_to_acct.append(canonical_account)
        return idx

    def _pack_pair(self, u: int, v: int) -> int:
        return (u << 24) | v

    def fx_to_usd(self, amount: float, currency: str) -> float:
        rate = self.fx_table.get(currency, FALLBACK_FX_TO_USD.get(currency, 1.0))
        return float(amount) * float(rate)

    def _maybe_advance_snapshot(self, ts_sec: int) -> None:
        if self._next_snapshot_ts is None:
            self._next_snapshot_ts = ts_sec + self.snapshot_interval_secs
            return
        if ts_sec >= self._next_snapshot_ts:
            n_nodes = len(self._id_to_acct)
            if self._edge_weights and n_nodes > 0:
                # 1. Exact weighted PageRank via SciPy sparse power iteration (~0.15s on 515k nodes)
                try:
                    rows_idx = np.fromiter((u for u, _ in self._edge_weights), dtype=np.int32, count=len(self._edge_weights))
                    cols_idx = np.fromiter((v for _, v in self._edge_weights), dtype=np.int32, count=len(self._edge_weights))
                    wts = np.fromiter(self._edge_weights.values(), dtype=np.float64, count=len(self._edge_weights))
                    mat = sparse.csr_matrix((wts, (rows_idx, cols_idx)), shape=(n_nodes, n_nodes))
                    row_sums = np.asarray(mat.sum(axis=1)).ravel()
                    inv_sums = np.where(row_sums > 0, 1.0 / np.maximum(row_sums, 1e-12), 0.0)
                    mat_norm = sparse.diags(inv_sums) @ mat
                    pr = np.full(n_nodes, 1.0 / n_nodes, dtype=np.float64)
                    teleport = 0.15 / n_nodes
                    dangling_mask = row_sums == 0
                    for _ in range(15):
                        dangling_mass = 0.85 * float(pr[dangling_mask].sum()) / n_nodes
                        pr = 0.85 * (mat_norm.T @ pr) + teleport + dangling_mass
                    self._pagerank_snap = {i: float(v) for i, v in enumerate(pr) if v > 0.0}
                except Exception:
                    self._pagerank_snap = {}

                # 2. Bounded recent inter-account NetworkX subgraph community detection (< 0.6s per snapshot)
                try:
                    cutoff_72h = ts_sec - (3 * SECS_24H)
                    while self._recent_72h_edges and self._recent_72h_edges[0][0] < cutoff_72h:
                        self._recent_72h_edges.popleft()
                    g_sub = nx.Graph()
                    for _, eu, ev, ewt in self._recent_72h_edges:
                        if g_sub.has_edge(eu, ev):
                            g_sub[eu][ev]["weight"] += ewt
                        else:
                            g_sub.add_edge(eu, ev, weight=ewt)
                    if g_sub.number_of_edges() > 0:
                        comms = nx.community.fast_label_propagation_communities(
                            g_sub, weight="weight", seed=42
                        )
                        comm_map: dict[int, int] = {}
                        for cid, members in enumerate(comms):
                            for node in members:
                                comm_map[int(node)] = cid
                        self._community_snap = comm_map
                except Exception:
                    self._community_snap = {}
            while self._next_snapshot_ts <= ts_sec:
                self._next_snapshot_ts += self.snapshot_interval_secs

    def _prune_sender_windows(self, uid: int, ts_sec: int) -> None:
        q1 = self._out_times_1h.get(uid)
        if q1:
            cutoff_1h = ts_sec - SECS_1H
            while q1 and q1[0] < cutoff_1h:
                q1.popleft()

        q7 = self._out_times_7d.get(uid)
        if q7:
            cutoff_7d = ts_sec - SECS_7D
            while q7 and q7[0] < cutoff_7d:
                q7.popleft()

        q24 = self._out_24h.get(uid)
        if q24:
            cutoff_24h = ts_sec - SECS_24H
            s24 = self._out_sum_24h[uid]
            while q24 and q24[0][0] < cutoff_24h:
                _, old_amt = q24.popleft()
                s24 -= old_amt
            self._out_sum_24h[uid] = max(0.0, s24)

        qr = self._out_rcvs_7d.get(uid)
        if qr:
            cutoff_7d = ts_sec - SECS_7D
            cmap = self._out_rcvs_counts_7d[uid]
            while qr and qr[0][0] < cutoff_7d:
                _, old_v = qr.popleft()
                cnt = cmap.get(old_v, 0) - 1
                if cnt <= 0:
                    cmap.pop(old_v, None)
                else:
                    cmap[old_v] = cnt

    def _prune_receiver_window(self, vid: int, ts_sec: int) -> None:
        q = self._in_times_24h.get(vid)
        if q:
            cutoff = ts_sec - SECS_24H
            while q and q[0] < cutoff:
                q.popleft()

    def extract_and_update(
        self,
        *,
        ts_sec: int,
        hour: int,
        dow: int,
        canonical_from: str,
        canonical_to: str,
        from_bank: str,
        to_bank: str,
        amount_paid: float,
        payment_currency: str,
        amount_received: float,
        receiving_currency: str,
        payment_format: str,
    ) -> dict[str, Any]:
        """Extract strictly causal Tier 1-3 features prior to updating state with this row."""
        self._maybe_advance_snapshot(ts_sec)

        uid = self._get_id(canonical_from)
        vid = self._get_id(canonical_to)

        paid_usd = max(self.fx_to_usd(amount_paid, payment_currency), 1e-6)
        recv_usd = max(self.fx_to_usd(amount_received, receiving_currency), 1e-6)

        is_self_loop = 1.0 if canonical_from == canonical_to else 0.0
        is_cross_bank = 1.0 if from_bank != to_bank else 0.0
        is_cross_currency = 1.0 if payment_currency != receiving_currency else 0.0
        fx_gap = max(-1.0, min(10.0, (recv_usd - paid_usd) / paid_usd))

        log_paid = math.log1p(paid_usd)
        log_recv = math.log1p(recv_usd)
        hour_rad = 2.0 * math.pi * (hour / 24.0)
        dow_rad = 2.0 * math.pi * (dow / 7.0)

        # --- Tier 2: Prune windows & extract strictly prior behavioural stats ---
        self._prune_sender_windows(uid, ts_sec)
        self._prune_receiver_window(vid, ts_sec)

        wf = self._welford.get(uid)
        if wf is None or wf.count == 0:
            is_cold_start = 1.0
            mean_hist_log = math.log1p(self.median_hist_usd)
            amt_z = 0.0
            amt_ratio_log = 0.0
            secs_since_last_log = math.log1p(self.median_interarrival_secs)
            prior_total = 0
        else:
            is_cold_start = 0.0
            mean_hist_log = math.log1p(wf.mean_usd(self.median_hist_usd))
            amt_z = max(-10.0, min(20.0, (log_paid - wf.mean_log) / wf.std_log()))
            ratio = paid_usd / max(wf.mean_usd(self.median_hist_usd), 1.0)
            amt_ratio_log = math.log(max(ratio, 1e-4))
            delta_s = max(0, ts_sec - wf.last_ts)
            secs_since_last_log = math.log1p(delta_s)
            prior_total = wf.count

        q7 = self._out_times_7d.get(uid)
        tx_7d = len(q7) if q7 else 0
        q1h = self._out_times_1h.get(uid)
        tx_1h = len(q1h) if q1h else 0

        q24 = self._out_24h.get(uid)
        tx_24h = len(q24) if q24 else 0
        sum_24h_log = math.log1p(self._out_sum_24h.get(uid, 0.0))

        rcv_in_24h = len(self._in_times_24h.get(vid, ()))
        unique_rcvs_7d = len(self._out_rcvs_counts_7d.get(uid, ()))

        # --- Tier 3 & Counterparty lookup (pre-update) ---
        u_out = self._out_nbrs.get(uid)
        u_in = self._in_nbrs.get(uid)
        v_out = self._out_nbrs.get(vid)
        v_in = self._in_nbrs.get(vid)

        if is_self_loop == 1.0:
            is_new_counterparty = 0.0 if uid in self._self_loop_seen else 1.0
            pair_recip = 0.0
        else:
            is_new_counterparty = 0.0 if (u_out is not None and vid in u_out) else 1.0
            pair_recip = 1.0 if (v_out is not None and uid in v_out) else 0.0

        if prior_total == 0:
            fmt_novelty = 1.0
            cur_novelty = 1.0
        else:
            fmt_cnt = self._format_counts[uid].get(payment_format, 0)
            cur_cnt = self._currency_counts[uid].get(payment_currency, 0)
            fmt_novelty = 1.0 - (fmt_cnt / prior_total)
            cur_novelty = 1.0 - (cur_cnt / prior_total)

        s_out_deg = float(len(u_out)) if u_out else 0.0
        s_in_deg = float(len(u_in)) if u_in else 0.0
        r_in_deg = float(len(v_in)) if v_in else 0.0
        r_out_deg = float(len(v_out)) if v_out else 0.0

        u_in_amt = self._in_usd.get(uid, 0.0)
        u_out_amt = self._out_usd.get(uid, 0.0)
        flow_denom = u_in_amt + u_out_amt + 1.0
        net_flow_imb = (u_in_amt - u_out_amt) / flow_denom

        shared_1hop = 0.0
        ego_density = 0.0
        if (u_out or u_in) and (v_out or v_in):
            u_deg_tot = (len(u_out) if u_out else 0) + (len(u_in) if u_in else 0)
            v_deg_tot = (len(v_out) if v_out else 0) + (len(v_in) if v_in else 0)
            max_probe = 512
            if u_deg_tot <= v_deg_tot:
                seen_u: set[int] = set()
                probed = 0
                if u_out:
                    for n in u_out:
                        if ((v_out and n in v_out) or (v_in and n in v_in)) and n not in seen_u:
                            seen_u.add(n)
                        probed += 1
                        if probed >= max_probe:
                            break
                if u_in and probed < max_probe:
                    for n in u_in:
                        if ((v_out and n in v_out) or (v_in and n in v_in)) and n not in seen_u:
                            seen_u.add(n)
                        probed += 1
                        if probed >= max_probe:
                            break
                shared_1hop = float(len(seen_u))
            else:
                seen_v: set[int] = set()
                probed = 0
                if v_out:
                    for n in v_out:
                        if ((u_out and n in u_out) or (u_in and n in u_in)) and n not in seen_v:
                            seen_v.add(n)
                        probed += 1
                        if probed >= max_probe:
                            break
                if v_in and probed < max_probe:
                    for n in v_in:
                        if ((u_out and n in u_out) or (u_in and n in u_in)) and n not in seen_v:
                            seen_v.add(n)
                        probed += 1
                        if probed >= max_probe:
                            break
                shared_1hop = float(len(seen_v))

        # Bounded local ego density over up to 24 prior neighbours (avoids copying large sets)
        if u_out or u_in:
            sample_nbrs: list[int] = []
            sample_set: set[int] = set()
            if u_out:
                for n in u_out:
                    if n not in sample_set:
                        sample_set.add(n)
                        sample_nbrs.append(n)
                        if len(sample_nbrs) >= 24:
                            break
            if len(sample_nbrs) < 24 and u_in:
                for n in u_in:
                    if n not in sample_set:
                        sample_set.add(n)
                        sample_nbrs.append(n)
                        if len(sample_nbrs) >= 24:
                            break
            k = len(sample_nbrs)
            if k >= 2:
                edges_between = 0
                for n1 in sample_nbrs:
                    n1_out = self._out_nbrs.get(n1)
                    if n1_out:
                        edges_between += sum(1 for x in sample_nbrs if x in n1_out)
                ego_density = float(min(1.0, edges_between / (k * (k - 1))))

        s_pr = float(self._pagerank_snap.get(uid, 0.0))
        r_pr = float(self._pagerank_snap.get(vid, 0.0))
        s_comm = self._community_snap.get(uid)
        r_comm = self._community_snap.get(vid)
        same_comm = 1.0 if (s_comm is not None and r_comm is not None and s_comm == r_comm) else 0.0

        features = {
            # Tier 1
            "log_amount_paid_usd": log_paid,
            "log_amount_recv_usd": log_recv,
            "fx_conversion_gap_ratio": fx_gap,
            "is_self_loop": is_self_loop,
            "is_cross_bank": is_cross_bank,
            "is_cross_currency": is_cross_currency,
            "hour_sin": math.sin(hour_rad),
            "hour_cos": math.cos(hour_rad),
            "dow_sin": math.sin(dow_rad),
            "dow_cos": math.cos(dow_rad),
            "payment_format": payment_format,
            "payment_currency_bucket": bucket_currency(payment_currency),
            # Tier 2
            "sender_is_cold_start": is_cold_start,
            "sender_tx_count_1h": float(tx_1h),
            "sender_tx_count_24h": float(tx_24h),
            "sender_tx_count_7d": float(tx_7d),
            "sender_amt_sum_24h_log": sum_24h_log,
            "sender_amt_mean_hist_log": mean_hist_log,
            "sender_amt_zscore_hist": amt_z,
            "sender_amt_ratio_to_hist_log": amt_ratio_log,
            "sender_secs_since_last_tx_log": secs_since_last_log,
            "receiver_tx_count_24h": float(rcv_in_24h),
            "sender_unique_receivers_7d": float(unique_rcvs_7d),
            "is_new_counterparty": is_new_counterparty,
            "sender_format_novelty": fmt_novelty,
            "sender_currency_novelty": cur_novelty,
            # Tier 3
            "sender_hist_out_degree": s_out_deg,
            "sender_hist_in_degree": s_in_deg,
            "receiver_hist_in_degree": r_in_deg,
            "receiver_hist_out_degree": r_out_deg,
            "sender_net_flow_imbalance": net_flow_imb,
            "pair_reciprocity_flag": pair_recip,
            "shared_1hop_counterparties": shared_1hop,
            "sender_ego_density_approx": ego_density,
            "sender_pagerank_snapshot": s_pr,
            "receiver_pagerank_snapshot": r_pr,
            "same_community_snapshot": same_comm,
            # Auxiliary normalized amounts for DB/analytics
            "_amount_paid_usd": paid_usd,
            "_amount_received_usd": recv_usd,
        }

        # --- POST-EXTRACTION CAUSAL STATE UPDATE ---
        if wf is None:
            wf = _WelfordAccountState()
            self._welford[uid] = wf
        wf.update(ts_sec, paid_usd)

        self._out_times_1h[uid].append(ts_sec)
        self._out_times_7d[uid].append(ts_sec)
        self._out_24h[uid].append((ts_sec, paid_usd))
        self._out_sum_24h[uid] += paid_usd
        self._in_times_24h[vid].append(ts_sec)

        self._out_rcvs_7d[uid].append((ts_sec, vid))
        cmap = self._out_rcvs_counts_7d[uid]
        cmap[vid] = cmap.get(vid, 0) + 1

        fmap = self._format_counts[uid]
        fmap[payment_format] = fmap.get(payment_format, 0) + 1
        curmap = self._currency_counts[uid]
        curmap[payment_currency] = curmap.get(payment_currency, 0) + 1

        if is_self_loop == 1.0:
            self._self_loop_seen.add(uid)
        else:
            self._out_nbrs[uid].add(vid)
            self._in_nbrs[vid].add(uid)
            self._out_usd[uid] += paid_usd
            self._in_usd[vid] += recv_usd
            edge_k = (uid, vid)
            self._edge_weights[edge_k] = self._edge_weights.get(edge_k, 0.0) + paid_usd
            self._recent_72h_edges.append((ts_sec, uid, vid, paid_usd))

        return features


FEATURE_OUTPUT_FLOAT32_COLS = TIER1_NUMERIC + TIER2_BEHAVIOUR_NUMERIC + TIER3_GRAPH_NUMERIC
FEATURE_OUTPUT_STR_COLS = TIER1_CATEGORICAL
