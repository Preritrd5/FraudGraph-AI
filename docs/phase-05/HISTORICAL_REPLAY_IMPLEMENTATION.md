# FraudGraph AI — Phase 5 Historical Replay Implementation

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Source Modules:** `backend/app/services/replay_service.py`, `backend/app/workers/job_runner.py`, `backend/app/api/v1/replay.py`

---

## 1. Chronological Replay & Bulk Scoring Engine

The Historical Replay Engine streams transactions from the held-out operational window (`100,000` chronologically sorted transactions, `causal_order_index` `4,942,676 .. 5,042,676`) in strict monotonic order while persisting real state transitions into Supabase PostgreSQL and broadcasting realtime table events:

1. **Session Lifecycle Management:** Supports `POST /api/v1/replay/sessions`, `start`, `pause`, `resume`, `stop`, `reset`, and `PATCH /api/v1/replay/sessions/{session_id}/speed`.
2. **Controlled Checkpoint Persistence:** Stores `last_causal_order_index`, `processed_count`, `flagged_count`, `status` (`pending`, `running`, `paused`, `completed`, `stopped`), and `speed_multiplier` in PostgreSQL `replay_sessions` + `replay_checkpoints`.
3. **Single-Tx & Batch Model Execution:** Each replay step loads the active model pipeline (`EXP-C` One-Class SVM by default) and scores transactions causally without future lookahead.
4. **High-Throughput Operational Scoring (`bulk_score_operational_slice`):** Uses PostgreSQL binary `COPY` (`copy_records_to_table`) for idempotent initial bulk scoring across all `100,000` operational transactions (`10,454` `suspicious_alerts`, `15` flagged `is_high_risk` accounts) inside our Supabase Free Tier DB budget (`266.16 MiB`).

---

## 2. Live Simulation Safeguards

- Background async execution uses bounded `asyncio` tasks coordinated via PostgreSQL status flags (`paused` / `stopped`) rather than detached orphan threads.
- UI controls subscribe via Supabase Realtime channels (`replay_sessions` and `suspicious_alerts`) alongside TanStack Query refetch synchronization.
- All replay events operate purely over authentic held-out IBM AML records (`HI-Small` Test window) with real model predictions—no synthetic random alerts are injected.
