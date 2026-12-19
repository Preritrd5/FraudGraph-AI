# FraudGraph AI — Backend Performance Report

**Document ID:** `FG-P4-DOC-12`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  

---

## 1. Test Conditions
- **Client / Server:** Local Windows workstation (`Python 3.13.6`, FastAPI `TestClient` + `uvicorn`), connecting over internet RTT to Supabase project `wraplivqioyxmxguwxxu` in AWS `ap-southeast-2` (Sydney) via Supavisor IPv4 Session Pooler (`aws-0-ap-southeast-2.pooler.supabase.com:5432`).
- **Scope:** Single-request foundational operations measured during live integration testing (`test_supabase_integration.py`).

---

## 2. Actual Observed Measurements

| Operation | Measured Latency (ms) | Notes & Bottleneck Context |
|---|---|---|
| `GET /api/v1/health/ready` (`SELECT 1` + table count) | **`1,672.0 ms`** | Includes cold Supavisor pooler + SSL + cross-region RTT (`ap-southeast-2`) |
| `GET /api/v1/auth/me` (JWKS ES256 verify + DB read) | **`1,315.8 ms`** | Includes initial JWKS fetch + cross-region query RTT |
| `PATCH /api/v1/profile` (JWT + UPDATE + `audit_logs`) | **`1,907.6 ms`** | Two sequential cross-region DB round-trips (`UPDATE` + `INSERT audit_logs`) |
| Signed Upload PUT (`phase4_test.csv` -> Storage) | **`1,659.1 ms`** | Cross-region TLS + Supabase Storage object write |
| Supabase Realtime `INSERT` WAL Delivery | **`1,052.0 ms`** | End-to-end DB insert $\rightarrow$ logical replication $\rightarrow$ WebSocket delivery |

**Engineering Observations:**
1. Cross-region RTT between the local workstation and `ap-southeast-2` accounts for ~300–1,000 ms per network hop; warm persistent FastAPI containers co-located near `ap-southeast-2` will see substantially lower latency (to be measured post-deployment in Phase 10).
2. No performance claims beyond these actual Phase 4 measurements are asserted.
