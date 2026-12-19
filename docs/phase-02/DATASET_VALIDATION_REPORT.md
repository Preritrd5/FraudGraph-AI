# FraudGraph AI — Dataset Validation Report (Controlled Sample EDA)

**Document ID:** `FG-P2-DOC-02`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Validation Scope:** Controlled representative sample (first **49,999** data rows / 4,963,544 bytes of `HI-Small_Trans.csv` and first **300** lines / 22,899 bytes of `HI-Small_Patterns.txt`) inspected via temporary Python script in scratch storage.  

> [!IMPORTANT]
> **Full-Dataset vs. Sample Distinction:** All quantitative statistics in Sections 2–4 below were **directly measured on the 49,999-row controlled sample**. Full-dataset metrics (~5.08M rows, ~5,100 illicit rows, 475,664,283 bytes) are cited separately from official IBM/Hugging Face file metadata and will be verified on the full file in Phase 5 ingestion.

---

## 1. Inspected Schema & Data Types (`HI-Small_Trans_sample.csv`)

**Observed Raw CSV Header (11 columns):**  
`['Timestamp', 'From Bank', 'Account', 'To Bank', 'Account', 'Amount Received', 'Receiving Currency', 'Amount Paid', 'Payment Currency', 'Payment Format', 'Is Laundering']`

| Col # | Raw CSV Header | Pandas Normalized Name | Observed Raw Format / Type | Canonical Target Type (Phase 5) |
|---|---|---|---|---|
| 0 | `Timestamp` | `Timestamp` | `YYYY/MM/DD HH:MM` string (e.g. `2022/09/01 00:20`) | `datetime64[ns, UTC]` / `TIMESTAMPTZ` |
| 1 | `From Bank` | `From Bank` | Zero-padded numeric string (e.g. `010`, `03208`) | `TEXT` (`from_bank_id`, preserve leading zeros) |
| 2 | `Account` | `Account` | Hex-like alphanumeric string (e.g. `8000EBD30`) | `TEXT` (`from_account_raw`) |
| 3 | `To Bank` | `To Bank` | Zero-padded numeric string (e.g. `001`, `010`) | `TEXT` (`to_bank_id`, preserve leading zeros) |
| 4 | **`Account`** *(duplicate name!)* | `Account.1` | Hex-like alphanumeric string (e.g. `8000F5340`) | `TEXT` (`to_account_raw`) |
| 5 | `Amount Received` | `Amount Received` | Decimal float string (2 decimal places observed) | `NUMERIC(18, 4)` in DB / `float64` in ML |
| 6 | `Receiving Currency` | `Receiving Currency` | String currency name (e.g. `US Dollar`, `Euro`) | `TEXT` / categorical |
| 7 | `Amount Paid` | `Amount Paid` | Decimal float string | `NUMERIC(18, 4)` in DB / `float64` in ML |
| 8 | `Payment Currency` | `Payment Currency` | String currency name | `TEXT` / categorical |
| 9 | `Payment Format` | `Payment Format` | Categorical string (`Reinvestment`, `Cheque`, etc.) | `TEXT` / categorical |
| 10 | `Is Laundering` | `Is Laundering` | Binary string (`0` or `1`) | `SMALLINT` / `BOOLEAN` |

**Critical Schema Finding #1 (Duplicate Header Name):** Columns 2 and 4 share the exact header string `Account` in the raw CSV. Positional column indexing or Pandas auto-disambiguation (`Account` vs `Account.1`) **must** be enforced during ingestion; Python `csv.DictReader` would silently overwrite column 2 with column 4!

---

## 2. Empirical Data Quality Checks (49,999-Row Sample)

| Quality Check | Observed Sample Result | Engineering Implication |
|---|---|---|
| **Rows Inspected** | **49,999** transactions | Covers first ~29 minutes (`2022-09-01 00:00` to `2022-09-01 00:29`) |
| **Missing / Null / NA Values** | **0** across all 11 columns (`{}`) | Clean synthetic generator output; still keep defensive null-handling for custom ML Lab uploads (`FR-G01`). |
| **Exact Duplicate Rows** | **0** | Note: identical minute-level transfers between two accounts could still occur legally; assign deterministic surrogate `tx_hash` / `source_row_index`. |
| **Timestamp Parse Errors** | **0** (`%Y/%m/%d %H:%M`) | Consistent formatting; minute-only granularity requires deterministic tie-breaking. |
| **Non-Monotonic Timestamp Rows** | **24,141 / 49,999 (48.28%)** | **Critical Finding #2:** Raw CSV rows are **NOT chronologically sorted**! Ingestion must sort stably by `(timestamp, source_row_index)` before chronological splitting or rolling feature calculation. |
| **Zero or Negative Amounts** | **0** (`Amount Received <= 0`: 0; `Amount Paid <= 0`: 0) | Minimum observed `Amount Paid` = `0.01`. |
| **`Amount Paid` Distribution (Sample)** | Min: `0.01` \| Median: `2,328.19` \| P95: `847,508.11` \| Max: `1,561,370,086.0` | Extreme right-skew ($>10^{11}$ dynamic range) plus mixed currencies; requires FX normalization + `log1p` scaling. |
| **Bank & Account Counts (Sample)** | Unique `From Bank`: `2,244` \| `To Bank`: `2,122` \| Combined unique banks: `2,499` \| Unique canonical `(Bank, Account)` nodes: `41,141` | High institutional cardinality; `From/To Bank` must NOT be one-hot encoded naively into 2,500+ sparse columns. |
| **Cross-Bank Raw Account ID Collisions** | **0** observed in 49,999-row sample | Even though 0 collisions appeared in the 49,999-row slice, canonical ID `"{bank_id}:{account_raw}"` is still enforced globally (`Section 5` requirement) to guarantee zero collision across 515K+ full-dataset accounts. |

---

## 3. Transaction, Currency, Label & Graph Distributions (49,999-Row Sample)

### 3.1 Payment Format & Self-Loop Findings (**Critical Finding #3**)
- **`Reinvestment`:** `36,783` (`73.57%`)
- **`Cheque`:** `4,664` (`9.33%`)
- **`Credit Card`:** `4,448` (`8.90%`)
- **`ACH`:** `2,138` (`4.28%`)
- **`Cash`:** `1,371` (`2.74%`)
- **`Wire`:** `575` (`1.15%`)
- **`Bitcoin`:** `20` (`0.04%`)
- **Self-Loops (`(From Bank, Account) == (To Bank, Account.1)`):** **`36,916 / 49,999 (73.83%)`**, overwhelmingly corresponding to `Reinvestment` transactions!
- **Architectural Implication:** In Graph Intelligence (`PG-03`) and NetworkX centrality (`FR-B06`), self-loops must be tracked as an explicit node attribute (`self_loop_count`, `reinvestment_ratio`) and **excluded from inter-account edge propagation / community detection** so 73.8% self-edges do not distort PageRank, cluster layout, or 3D force simulation!

### 3.2 Currency Distribution & Embedded FX Ratios (**Critical Finding #4**)
- **Paid Currencies (Sample):** `US Dollar` (`49,856`), `Euro` (`64`), `Yuan` (`39`), `Bitcoin` (`19`), `Rupee` (`12`), `Yen` (`6`), `Australian Dollar` (`1`), `Mexican Peso` (`1`), `UK Pound` (`1`).
- **Receiving Currencies (Sample):** `US Dollar` (`49,922`), `Euro` (`40`), `Bitcoin` (`19`), `Yuan` (`7`), `Rupee` (`4`), `Australian Dollar` (`2`), `Mexican Peso` (`2`), `UK Pound` (`2`), `Yen` (`1`).
- **Cross-Currency Rows (`Receiving Currency != Payment Currency`):** **`114` rows** in sample. Inspecting sample mismatches revealed consistent implicit simulation FX rates (e.g., `52.11 Euro -> 61.06 USD` $\approx 1.17175\text{ USD/EUR}$; `76.06 Euro -> 89.12 USD` $\approx 1.17170\text{ USD/EUR}$; `17.69 AUD -> 12.52 USD` $\approx 0.70774\text{ USD/AUD}$).

### 3.3 Label Distribution & Temporal Clustering (**Critical Finding #5**)
- **Sample Labels:** `0`: `49,997` | `1`: `2` (`0.004%` in first 29 minutes vs. ~`0.10%` across the full ~10-day dataset).
- **Inspection of `HI-Small_Patterns_sample.txt`:** Confirmed structured blocks (`BEGIN LAUNDERING ATTEMPT - FAN-OUT: Max 16-degree Fan-Out`, `BEGIN LAUNDERING ATTEMPT - CYCLE: Max 10 hops`) whose constituent transactions span multiple days (`2022/09/01` through `2022/09/04`) and predominantly use `ACH` across multiple banks and currencies.
- **Implication:** **Never** slice a naive head(50,000) CSV prefix as a standalone evaluation dataset! Both ML evaluation and operational DB ingestion windows must cover multi-day chronological spans (measured on the full sorted dataset in Phase 5) so multi-day laundering chains remain intact.
