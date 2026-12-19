# FraudGraph AI — Phase 5 Dataset Ingestion Report

**Phase:** 5/10 — Machine Learning & Graph Intelligence Engine  
**Primary Dataset:** IBM Transactions for Anti-Money Laundering (`HI-Small`)  
**Dataset Registry UUID:** `2917672d-f3eb-4df3-b448-91422060c329`  
**Owner ID:** `12b5708b-fd33-43fa-a69a-b09d9901d32c`  
**Status:** Executed & Verified Against Live Dataset Files and Supabase PostgreSQL

---

## 1. Acquired Source Artifacts & Cryptographic Checksums

Dataset ingestion runs from `backend/app/ml/ingestion.py` over the local `HI-Small` source files stored in `data/raw/`:

| Artifact File | Role | Exact Size (Bytes) | SHA-256 Digest |
|---|---|---:|---|
| `HI-Small_Trans.csv` | Raw directed financial transactions (`11` source columns) | `475,664,283` | `b19d39f515523373f991b689c07e11e7b0b95c17a2c27a87d91584ae16c5b040` |
| `HI-Small_Patterns.txt` | Typology sequence annotations (`BEGIN LAUNDERING ATTEMPT ...`) | `323,844` | `2c546b5ce6009e73851f0139af053cf845f08bf92f3bc82fe1eb937dec2ef39b` |
| `HI-Small_accounts.csv` | Supplementary entity & bank metadata | `34,053,187` | `786808526e33cfc441212dd6fccda7edfc24172149bed59c6ef59b186836b014` |

Compiled output artifacts in `data/processed/`:
- Feature Parquet matrix: `data/processed/hi_small_features.parquet` (`487,199,517` bytes, `5,078,345` rows, `1,160.97`s build time).
- Manifest audit file: `data/processed/hi_small_manifest.json` (`3,294` bytes).

---

## 2. Schema Validation & Raw Dataset Audit (`HI-Small_Trans.csv`)

Expected header (`IBM_AML_RAW_HEADER`):
`['Timestamp', 'From Bank', 'Account', 'To Bank', 'Account', 'Amount Received', 'Receiving Currency', 'Amount Paid', 'Payment Currency', 'Payment Format', 'Is Laundering']`

Normalized schema (`NORMALIZED_COLUMNS`):
`['tx_timestamp_str', 'from_bank_code', 'from_account_raw', 'to_bank_code', 'to_account_raw', 'amount_received', 'receiving_currency', 'amount_paid', 'payment_currency', 'payment_format', 'is_laundering']`

| Audit Metric | Verified Full-Dataset Count | Notes |
|---|---:|---|
| Raw rows ingested | `5,078,345` | `0` dropped invalid rows; `0` timestamp parse failures; `0` missing values across all 11 columns |
| Exact duplicate rows detected | `9` | Audited deterministically; raw causal ordering index preserved |
| Non-monotonic raw timestamp transitions | `2,418,736` | Sorted globally by `(tx_timestamp, raw_row_idx)` prior to historical feature computation |
| Unique banks / unique accounts | `30,528` / `515,088` | Canonical key `${bank_code}:${account_raw}` prevents cross-bank collisions |
| Illicit transactions (`is_laundering = 1`) | `5,177` (`0.1019%`) | Class imbalance ratio ~`980:1` (`0.001019` positive rate) |
| Self-loop transfers (`from == to`) | `591,212` | Retained cleanly as genuine topological indicators |
| Cross-institution / cross-currency transfers | `4,387,090` / `72,170` | Preserves cross-bank and cross-currency structure |
| Dataset timestamp span | `2022-09-01T00:00:00+00:00` to `2022-09-18T16:18:00+00:00` | Full chronological horizon |

---

## 3. Resource-Aware Supabase Operational Ingestion

Per the Supabase Free Tier (`500 MiB` database storage cap) documented in Phase 4 (`DATABASE_RESOURCE_ASSESSMENT.md`), loading all `5.078M` raw transactions and derived prediction rows simultaneously into PostgreSQL would exceed the cloud storage allowance.

Implemented dual-tier separation (`backend/app/ml/ingestion.py`):
1. **Offline Scientific Corpus (`data/processed/hi_small_features.parquet`):** All `5,078,345` chronologically sorted transactions and their leakage-free features remain on local disk for Scikit-learn training, validation, unseen-typology stress tests, and scalability benchmarks.
2. **Operational Interactive Database Slice (Supabase PostgreSQL):** A contiguous causal window from the **held-out test partition** was bulk-ingested via PostgreSQL binary `COPY` (`copy_records_to_table`) for live dashboard analytics, historical replay, and 2D/3D graph exploration:
   - **Operational transactions loaded:** `100,000` (`causal_order_index` range `[4,942,676, 5,042,676]`)
   - **Upserted canonical accounts:** `77,839`
   - **Illicit positives within operational slice:** `290`
   - **Verified Total Supabase DB Footprint (including 100k predictions, 10,454 alerts, 5 models, 15 evaluations, graph snapshot):** `266.16 MiB` (`279,090,867` bytes), safely below `500 MiB`.

Contiguous chronological slicing was strictly used instead of random transaction sampling so counterparty edges, multi-hop graph paths, and temporal account histories inside the operational window stay topologically connected.

---

## 4. Typology Breakdown & Operational Limitations

Matched `HI-Small_Patterns.txt` ground-truth laundering typologies across the `5,177` full-corpus positive records:
- `UNASSIGNED`: `1,968` | `GATHER-SCATTER`: `716` | `SCATTER-GATHER`: `626` | `STACK`: `466` | `FAN-OUT`: `342` | `FAN-IN`: `318` | `CYCLE`: `287` | `BIPARTITE`: `263` | `RANDOM`: `191`.

**Methodological Disclaimers:**
- `is_laundering` labels represent simulated AML patterns, not all real-world fraud schemes (such as credentialed account takeover or card-present fraud).
- Anomalous scores indicate structural or behavioural statistical deviation requiring human review rather than legal proof.
