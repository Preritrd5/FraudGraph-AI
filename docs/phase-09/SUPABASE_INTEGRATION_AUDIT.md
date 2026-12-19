# FraudGraph AI — Supabase Integration Audit

**Document ID:** `FG-P9-10`  
**Phase:** Phase 9/10  
**Project ID:** `wraplivqioyxmxguwxxu` (PostgreSQL `17.12` via Supavisor IPv4 Pooler)

---

## 1. Authoritative Persistence & Governance Verification

| Surface | Verified Specification | Live Evidence |
|---|---|---|
| **PostgreSQL Schema** | `25` normalized application tables across Phases 4 & 8 | `/api/v1/health/ready` (`tables_present: 25`), `test_supabase_integration.py` |
| **Row Level Security** | `25/25` tables with RLS enabled; owner isolation on cases, notes, evidence, reports, jobs, preferences | `test_rls_cross_user_isolation_and_client_write_blocking`, `test_phase9_live_e2e_security.py` |
| **Storage Footprint** | `266.16 MiB` total DB footprint under `500 MiB` Free-Tier limit (5.078M rows offline Parquet + 100k operational DB slice) | Phase 5 capacity audit preserved |
| **Private Storage Buckets** | `4` buckets (`datasets`, `models`, `evidence`, `reports`) | Verified private access, SHA-256 verification on `models`, signed PDF/PNG downloads in `test_phase9_live_e2e_security.py` |
| **Realtime Publication** | `10` selective tables (`alerts`, `replay_sessions`, `ml_experiments`, `investigation_cases`, etc.) | `test_realtime_postgres_changes_delivery_and_isolation` PASSED + `Realtime: subscribed` in UI |
| **Zero Substitute Stores** | Static scan confirmed `0` SQLite, MongoDB, JSON DB, or `localStorage` data-persistence substitutes | Clean codebase audit (`FRONTEND AUDIT HITS: 0`, `BACKEND AUDIT HITS: 0`) |
