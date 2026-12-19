# FraudGraph AI — Storage Integration Report

**Document ID:** `FG-P4-DOC-06`  
**Phase:** Phase 4/10 — Supabase Integration & Backend Infrastructure  

---

## 1. Private Bucket Configuration (`storage.buckets`)

| Bucket ID | Public | Size Limit | Allowed MIME Types | Access & Security Boundary |
|---|---|---|---|---|
| `datasets` | `false` | `45 MiB` (`47,185,920 B`) | `text/csv`, `application/csv`, `application/octet-stream`, `application/vnd.apache.parquet` | Owner prefix `<user_id>/<uuid>_<safe_filename>`; signed upload & download URLs |
| `models` | `false` | `100 MiB` (`104,857,600 B`) | `application/octet-stream` | **Trusted server `service_role` only** — arbitrary client uploads/downloads blocked (`SEC-09`) |
| `evidence` | `false` | `10 MiB` (`10,485,760 B`) | PNG, JPEG, PDF, JSON, plain text, CSV | Owner prefix `<user_id>/...`; `SELECT`/`INSERT`/`UPDATE`/`DELETE` RLS on `storage.objects` |
| `reports` | `false` | `10 MiB` (`10,485,760 B`) | Markdown, plain text, JSON, HTML, PDF | Backend-generated; owner read/delete via short-lived signed URLs |

---

## 2. Verified Live Storage Operations (`test_supabase_integration.py`)
1. Prepared controlled signed upload URL (`POST /api/v1/datasets/upload-prepare`) enforcing safe filename regex, `.csv`/`.parquet` extension, and `45 MiB` cap.
2. Uploaded harmless CSV bytes via `PUT` (`HTTP 200`).
3. Generated authorized 60s signed download URL for User A (`POST /api/v1/storage/signed-url`) and retrieved exact CSV payload (`HTTP 200`).
4. Verified User B requesting User A's object signed URL was rejected with **`HTTP 403 Forbidden`**.
5. Verified controlled object deletion (`DELETE /api/v1/storage/object` $\rightarrow$ `HTTP 204`) plus `audit_logs` entry.
