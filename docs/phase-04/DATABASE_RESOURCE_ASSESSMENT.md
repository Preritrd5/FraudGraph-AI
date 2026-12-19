# FraudGraph AI — Supabase Database & Resource Assessment

**Document ID:** `FG-P4-DOC-11`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  

---

## 1. Observed Target Project Telemetry (`wraplivqioyxmxguwxxu`)

- **Database Engine:** PostgreSQL `17.12` (`aarch64-unknown-linux-gnu`) in AWS `ap-southeast-2` (Sydney).
- **Pre-Migration Database Size:** `11,114,163 bytes` (`~10.60 MiB`).
- **Connection Routing Finding:** Direct `db.wraplivqioyxmxguwxxu.supabase.co:5432` resolves only to an IPv6 `AAAA` address (`2406:da1c:4c7:f802:0:e329:5f5c:1365`), causing `socket.gaierror` on IPv4-only networks. `PostgresPoolManager` automatically connects via Supabase's official IPv4 **Supavisor Session Pooler** (`aws-0-ap-southeast-2.pooler.supabase.com:5432`, `statement_cache_size=0`, pool `1..8`).

---

## 2. Capacity & Large Dataset Ingestion Plan (Phase 5 Alignment)

| Resource | Free-Tier Ceiling | Phase 4 Baseline | Phase 5 Operational Plan |
|---|---|---|---|
| **PostgreSQL Database** | `500 MB` (7-day idle pause) | `~11–13 MB` (schema + 50 indexes, empty rows) | Bounded chronological slice of `HI-Small` (`~150K` operational txs + `~100K` accounts $\approx 178\text{ MB}$ est.), leaving $>300\text{ MB}$ headroom. Full `5.08M`-row ML training/evaluation stays in local Parquet (`data/processed/`). |
| **Storage Buckets** | `1 GB` total / `50 MB` per file | `4` empty private buckets (`datasets` capped at `45 MiB`) | Stores `.joblib` artifacts, case evidence, exported reports, and valid `<45 MiB` custom uploads. |
| **Realtime** | `200` concurrent / `2M` msgs/mo | `5` selective low-volume tables | Excludes `transactions` & `predictions` bulk tables; replay emits only `alerts` + session checkpoints. |
| **Auth / Connections** | `Supavisor` pool limits | Bounded `asyncpg` pool (`max_size=8`) | Avoids connection exhaustion under concurrent FastAPI requests. |
