# FraudGraph AI — Phase 8 Report Generation Implementation

**Phase:** 8/10 — Explainable AI & Fraud Investigation Workspace  
**Engine:** `ReportLab 5.1.3` (`backend/app/services/report_pdf.py`)  
**Verification:** `pypdf 7.4.0` multi-page PDF parsing verified in `backend/tests/test_phase8_xai_and_cases.py`  
**Storage Bucket:** Private `reports` bucket (`<owner_id>/cases/<case_id>/report-v<N>-<id8>.pdf`)

---

## 1. Server-Side Enterprise PDF Architecture (`render_investigation_pdf_bytes`)

Every report builds live from authoritative PostgreSQL records via `_load_case_dossier()` and `get_or_generate_prediction_explanation()` without hardcoded verdict summaries:
- **Brand & Header Chrome:** Repeating page header (`FRAUDGRAPH AI | FINANCIAL INTELLIGENCE INVESTIGATION REPORT`), Case Number, Report Version (`v1`, `v2`, ...), Report UUID, UTC generation timestamp, and page numbering (`Page N`).
- **Required Dossier Sections Included:**
  1. Scope, Objective, Status/Priority & Dataset/Model Versions (`tbl_meta`)
  2. Flagged Linked Transactions & Accounts Tables (`repeatRows=1` pagination)
  3. Embedded Vector Charts (`reportlab.graphics.charts.barcharts.HorizontalBarChart`) for Layer 1 Statistical Z-Scores & Layer 2 OCSVM Local Perturbation Deltas + Layer 3 Graph Context
  4. Human Verification Verdicts & Immutable Evidence References
  5. Investigator Notes
  6. Chronological Investigation Audit Timeline
  7. Epistemic Limitations & Non-Proof Governance Attestation
- **Versioning, Integrity & Private Storage:** Auto-increments `report_version` per `(case_id, format)` (`uq_case_report_version`), computes SHA-256 checksum & byte size, uploads exclusively to private Supabase Storage `reports` bucket, and serves time-limited signed URLs strictly to `case.owner_id == current_user.user_id`.
