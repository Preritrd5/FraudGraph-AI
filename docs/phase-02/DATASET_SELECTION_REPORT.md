# FraudGraph AI — Dataset Selection Report

**Document ID:** `FG-P2-DOC-01`  
**Phase:** Phase 2/10 — Dataset Research & System Architecture  
**Primary Dataset Selected:** **IBM Transactions for Anti-Money Laundering (AML) — `HI-Small` Variant**  

---

## 1. Selection Criteria & Official Sources

The dataset must support One-Class Classification (`sklearn.svm.OneClassSVM`), chronological normal-only training, causal account behavioural profiling, directed NetworkX transaction graph construction, multi-hop laundering topology inspection, and interactive 2D/3D network exploration without using private banking PII.

Official references verified in Phase 1 and Phase 2:
- **Official GitHub Repository:** `https://github.com/IBM/AML-Data` (Repository code: `Apache-2.0`; Dataset release: `CDLA-Sharing-1.0`)
- **Official Kaggle Distribution:** `https://www.kaggle.com/datasets/ealtman2019/ibm-transactions-for-anti-money-laundering-aml`
- **Verified Hugging Face Mirror Metadata (`OsamaMIT/IBM-AML-HI`):** Used in Phase 2 to inspect exact byte sizes and pull a controlled 49,999-row / 300-line sample without downloading multi-GB files prematurely.

---

## 2. Dataset Variant Comparison (`HI-Small` vs. `LI-Small` vs. `Medium/Large`)

*(Full-dataset statistics below come from published IBM AML-Data metadata and verified Hugging Face tree byte sizes; they are explicitly distinguished from Phase 2 sample statistics in [DATASET_VALIDATION_REPORT.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-02/DATASET_VALIDATION_REPORT.md).)*

| Criterion | `HI-Small` (**Selected Primary**) | `LI-Small` (Secondary Imbalance Check) | `HI-Medium` / `LI-Medium` & `Large` |
|---|---|---|---|
| **Transaction File Size** | **475,664,283 bytes (~453.6 MiB)** *(HF `HI-Small_Trans.csv`)* | ~620 MB compressed / ~1.6–2.0 GB CSV *(published metadata)* | `HI-Medium_Trans.csv`: **3,031,783,420 bytes (~2.82 GiB)** |
| **Total Transactions (Published)** | **~5.08 million** (~5,078,345 rows) | **~6.92 million** (~6,924,049 rows) | Tens of millions+ |
| **Unique Accounts (Published)** | ~515K accounts (`HI-Small_accounts.csv`: 34,053,187 bytes) | Comparable ~500K–700K tier | Millions of accounts |
| **Illicit Count & Class Imbalance** | **~5,100** illicit rows (**~0.10%** prevalence) | **~4,000** illicit rows (**~0.058%** prevalence) | Higher absolute counts, similar extreme imbalance |
| **Timestamps** | Minute-resolution (`YYYY/MM/DD HH:MM`), multi-day span | Minute-resolution, multi-day span | Extended multi-week span |
| **Financial Institutions** | Numeric bank identifiers (`From Bank`, `To Bank`; 2,499 distinct banks observed in first 49,999 rows) | Multi-bank | Multi-bank |
| **Amounts & Currencies** | `Amount Received`, `Receiving Currency`, `Amount Paid`, `Payment Currency` (multi-currency) | Same 11-column schema | Same 11-column schema |
| **Payment Formats** | `Reinvestment`, `Cheque`, `Credit Card`, `ACH`, `Cash`, `Wire`, `Bitcoin` | Same formats | Same formats |
| **Ground-Truth & Topology Logs** | `Is Laundering` (`0`/`1`) + `HI-Small_Patterns.txt` (323,844 bytes) | `Is Laundering` + `LI-Small_Patterns.txt` | Companion `*_Patterns.txt` (2.28 MB+ for Medium) |
| **Graph & Behavioural Feasibility** | **High** — dense multi-bank transfers + fan-in/fan-out/cycle patterns | **High** | High, but multi-GB NetworkX RAM overhead |
| **Licensing** | **CDLA-Sharing-1.0** (free academic/research/competition use with share-alike obligation for redistributed derivatives) | **CDLA-Sharing-1.0** | **CDLA-Sharing-1.0** |
| **Local & Supabase Storage Fit** | Full CSV fits local Parquet processing (~150–300 MB Parquet); operational DB slice fits 500 MB Supabase Free Tier | ~35% larger raw volume with fewer positive examples | Exceeds single-node interactive RAM/storage budgets |
| **Competition Demo Suitability** | **Optimal** — sufficient positive cases across train/val/test chronological windows for PR curves, `Precision@K`, and unseen typology tests | Fewer positive test examples under chronological split | Too slow for interactive lab retraining |

---

## 3. Final Dataset Decision & Justification

**Selected Primary Dataset:** **`HI-Small`** (`HI-Small_Trans.csv` + `HI-Small_Patterns.txt`, optionally enriched with `HI-Small_accounts.csv` entity metadata if verified from the same official/mirror distribution in Phase 5).

**Technical Justification:**
1. **Superior Positive Support Under Chronological Splitting:** With ~5,100 illicit rows vs. ~4,000 in `LI-Small`, `HI-Small` yields more reliable Precision-Recall curves, `Precision@K` ($K \le 1000$), and unseen-pattern validation splits without sacrificing realistic extreme class imbalance (~0.10%).
2. **Tractable Single-Node Footprint:** At ~475.7 MB raw CSV (~453.6 MiB), `HI-Small` converts cleanly into ~150–250 MB compressed Parquet for offline ML/NetworkX pipelines, while allowing a curated chronological operational window (e.g., 100,000–250,000 transactions) to fit comfortably inside Supabase PostgreSQL's 500 MB Free-Tier ceiling.
3. **Rich Multi-Hop Laundering Ground Truth:** `HI-Small_Patterns.txt` explicitly groups illicit chains (`FAN-OUT`, `CYCLE`, etc.), enabling genuine graph-topology evaluation and unseen anomaly holdout analysis (`FR-A04`).
4. **No Alternative Dataset Needed:** Alternative public datasets (e.g., PaySim, IEEE-CIS, Elliptic) lack either true multi-bank directed account graphs, multi-currency payment formats, or explicit non-crypto banking transfer topologies. IBM `HI-Small` satisfies every mandatory requirement.

---

## 4. Explicit Domain & Generalization Disclaimers

1. **Money Laundering $\neq$ All Financial Fraud:** IBM AML-Data labels **money laundering** (`Is Laundering`), not card-not-present chargebacks, authorized push-payment scams, or credit application fraud.
2. **Anomalous $\neq$ Criminal:** Any One-Class SVM outlier indicates statistical/structural rarity relative to learned normal baselines and requires human investigation—never automated proof of guilt.
3. **Account Takeover (ATO) Limitation:** Because IBM AML-Data contains zero IP, device, browser, or authentication telemetry, `FR-A09` is implemented strictly as **Behavioural Shift Indicators (ATO Proxy)** with explicit UI disclosures.
4. **Unseen Anomaly Evaluation:** Generalization to unseen behaviours cannot be assumed; it will be empirically measured in Phase 5 via future temporal test windows and held-out pattern typologies.
5. **Synthetic Origin:** AMLSim synthetic patterns may exhibit cleaner structural regularity than live banking systems; real-world deployment would require domain recalibration and live drift monitoring.
