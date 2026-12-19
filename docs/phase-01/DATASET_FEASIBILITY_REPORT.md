# FraudGraph AI — Dataset Feasibility Report

**Document ID:** `FG-DOC-05`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  

---

## 1. Preliminary Dataset Candidate

The finalized preliminary dataset candidate is the **IBM Transactions for Anti-Money Laundering (AML)** synthetic dataset:
- **Official GitHub Reference:** `https://github.com/IBM/AML-Data`
- **Kaggle Reference:** `https://www.kaggle.com/datasets/ealtman2019/ibm-transactions-for-anti-money-laundering-aml`

> [!NOTE]
> Per Phase 1 constraints, no full dataset download or processing was performed during Phase 1. Schema, scale, and licensing findings below are verified from official IBM AML-Data repository documentation and dataset metadata. Final variant selection and empirical EDA occur in **Phase 2**.

---

## 2. Availability, Licensing & Permitted Usage

| Aspect | Verified Details |
|---|---|
| **Public Availability** | Freely available via IBM's GitHub (`IBM/AML-Data`) and Kaggle (`ealtman2019/ibm-transactions-for-anti-money-laundering-aml`). |
| **Data License** | **CDLA-Sharing-1.0** (Community Data License Agreement – Sharing – Version 1.0). Permits research, analysis, modification, and redistribution provided shared derivatives retain CDLA-Sharing-1.0 terms. |
| **Code License** | Associated IBM repository scripts are licensed under **Apache-2.0**. |
| **Privacy Compliance** | 100% synthetic virtual-world multi-agent simulation (AMLSim-derived). Contains zero real consumer PII or proprietary bank records, satisfying Phase 1 privacy requirements. |

---

## 3. Available Small Dataset Variants & Scale

| Variant | Approx. Total Rows | Approx. Illicit Rows (`Is Laundering = 1`) | Illicit Rate | Approx. File Size | Suitability Assessment |
|---|---|---|---|---|---|
| **`HI-Small`** (`HI-Small_Trans.csv`) | ~5.08 million (~5,078,345) | ~5,100 | ~0.10% | ~476 MB compressed / ~1.2–1.5 GB CSV | **Primary Recommended Candidate** for Phase 2 inspection: provides higher illicit count for meaningful validation/test precision-recall and `Precision@K` evaluation while remaining tractable on standard developer hardware. |
| **`LI-Small`** (`LI-Small_Trans.csv`) | ~6.92 million (~6,924,049) | ~4,000 | ~0.058% | ~620 MB compressed / ~1.6–2.0 GB CSV | Secondary stress-test candidate for extreme imbalance sensitivity. |
| **`Medium` / `Large` variants** | Tens of millions+ | Higher absolute count | ~0.05%–0.1% | Multi-GB | Out of scope for interactive web DB ingestion; unsuitable for Phase 2 baseline on single-node developer machines. |

Companion files in the official IBM release include `*_Patterns.txt` (structured text logs marking `BEGIN LAUNDERING ATTEMPT` / `END LAUNDERING ATTEMPT` blocks and typology names such as fan-in, fan-out, cycle, scatter-gather, bipartite, stack, random). *(Note: derived mirrors sometimes include `accounts.csv` entity metadata; availability in the exact chosen official download will be verified in Phase 2.)*

---

## 4. Schema & Attribute Assessment (`*_Trans.csv`)

| Col # | Column Name | Observed Type | Analytical Utility |
|---|---|---|---|
| 0 | `Timestamp` | String (`YYYY/MM/DD HH:MM`) | Enables chronological train/val/test partitioning, historical replay, rolling velocity features, inter-arrival timing, and temporal graph snapshots. *(Resolution is minute-level; intra-minute ordering requires deterministic row-order tie-breaking.)* |
| 1 | `From Bank` | Integer (`int64`) | Distinguishes originating institution; enables intra-bank vs. cross-bank transfer flags. |
| 2 | `Account` | String | Source account identifier. Combined `(From Bank, Account)` uniquely identifies sender nodes for graph construction and behavioural profiling. |
| 3 | `To Bank` | Integer (`int64`) | Destination institution identifier. |
| 4 | `Account.1` | String | Destination account identifier. Combined `(To Bank, Account.1)` uniquely identifies receiver nodes. |
| 5 | `Amount Received` | Float (`float64`) | Beneficiary-side value; enables amount distribution profiling and split/conversion discrepancy checks. |
| 6 | `Receiving Currency` | String | Destination currency; enables cross-currency and FX-conversion anomaly detection. |
| 7 | `Amount Paid` | Float (`float64`) | Originator-side payment value; primary monetary magnitude feature (requires currency normalization in Phase 2/5). |
| 8 | `Payment Currency` | String | Payment currency; supports currency diversity profiling per account. |
| 9 | `Payment Format` | String | Channel (`ACH`, `Wire`, `Credit Card`, `Cheque`, `Bitcoin`, `Cash`, `Reinvestment`, etc.); supports channel-shift anomaly detection. |
| 10 | `Is Laundering` | Integer (`0`/`1`) | Ground-truth binary label. **Strictly excluded from One-Class SVM training inputs** (used only to filter normal-only training rows and evaluate validation/test metrics). |

---

## 5. Feasibility by Core Capability

- **Directed Financial Graph Construction (`FR-B01`..`FR-B11`):** **Feasible.** Every row defines a clean directed edge `(From Bank, Account) -> (To Bank, Account.1)` with timestamp, amount, currency, and format attributes. Multi-hop laundering topologies (`*_Patterns.txt`) make network centrality, cycle participation, and fan-in/fan-out analytics directly relevant.
- **Behavioural Profiling (`FR-A05`, `FR-A10`):** **Feasible.** Minute-level timestamps and persistent account IDs allow strictly causal rolling baselines (transaction count, spend velocity, rolling mean/std, counterparty novelty, currency/format entropy).
- **One-Class Anomaly Detection (`FR-A03`, `FR-G04`):** **Feasible.** The ~99.9% normal class (`Is Laundering = 0`) cleanly supports normal-only `OneClassSVM` fitting, while the ~0.1% illicit class provides rigorous novelty-detection evaluation.
- **Computational Requirements:** Full 5.08M-row CSV fits in ~1.5–2.5 GB RAM in Pandas (with categorical/float32 optimizations) and ~150–300 MB as compressed Parquet, whereas loading all 5.08M rows into a Free-Tier Supabase PostgreSQL database (500 MB cap) is **not feasible** without chronological windowing/sampling for the interactive operational database.

---

## 6. Critical Dataset Limitations & Domain Distinctions

### 6.1 Money Laundering vs. General Financial Fraud
FraudGraph AI's domain includes financial fraud and AML intelligence, but **IBM AML-Data models money laundering specifically**, not all forms of financial fraud:
- **Money Laundering (Present in Dataset):** Multi-step placement, layering, and integration flows across accounts and banks (fan-in, fan-out, cycles, scatter-gather), often involving multiple legitimate-looking transfers used to obscure illicit origin.
- **General Financial Fraud (Not Explicitly Modeled):** Authorized push payment scams, friendly fraud, stolen credit card CNP (card-not-present) chargebacks, synthetic identity origination, or merchant fraud are **not** explicitly represented in IBM AML-Data.
- **Documentation & UI Requirement:** All ML Lab reports, UI tooltips, and competition materials must accurately frame model evaluation on IBM AML-Data as **anti-money laundering / illicit fund-flow anomaly detection**, while supporting custom schema uploads in ML Lab (`FR-G01`) for broader transaction fraud schemas.

### 6.2 Account Takeover (ATO) Detection Limitations (`FR-A09`)
- **What True ATO Detection Requires:** Device fingerprints, IP geolocation/ASN jumps, user-agent/OS changes, failed login bursts, MFA/credential reset events, and session-level behavioural biometrics.
- **What IBM AML-Data Actually Contains:** Account IDs, banks, timestamps, amounts, currencies, and payment formats—**zero authentication, device, IP, or session telemetry**.
- **Required Engineering Handling (No Silent Removal):**
  1. **Retain `FR-A09`** as a conditionally feasible feature.
  2. Implement **Behavioural Shift Indicators (Proxy)** derived from sudden out-of-character account velocity spikes, abrupt amount jumps, unfamiliar currency adoption, and sudden novel-counterparty bursts.
  3. **Explicit UI & Report Disclosure:** Clearly label these indicators in Account Intelligence (`PG-04`) and XAI panels as *"Behavioural Shift Indicators (ATO Proxy — lacks device/IP/auth telemetry in current dataset)"*.
  4. **Extensible Schema Hook:** Document optional extended upload fields (`device_id`, `ip_country`, `auth_event_flag`) in Phase 2 so genuine ATO telemetry can be ingested if a richer dataset is supplied later.

### 6.3 Other Dataset Constraints
- **Currency Normalization:** `Amount Paid` / `Amount Received` span multiple currencies (`US Dollar`, `Euro`, `Yen`, `Bitcoin`, etc.) without an explicit FX rate table in `*_Trans.csv`. Phase 2 must define a deterministic FX normalization strategy (either inferred empirical cross-currency pairs present in dual-currency rows or documented static reference rates, never silent raw comparison across currencies).
- **Synthetic Artifact Risk:** Virtual-world patterns may exhibit cleaner regularity than noisy real-world banking feeds; ML Lab must communicate synthetic provenance transparently (`FR-D10`).
