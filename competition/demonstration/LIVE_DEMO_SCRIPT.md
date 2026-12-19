# FraudGraph AI — Live Competition Demonstration Script (7–8 Minutes)

## 0. Pre-Demo Checklist (3 Minutes Before Presenting)

1. Confirm FastAPI (`127.0.0.1:8000`) health returns `ml_model_loaded: true` and `graph_engine_ready: true`.
2. Open `http://127.0.0.1:3000` in **Midnight Intelligence** dark theme at `1440x900` logged in as an authenticated investigator.
3. Pre-load `data/processed/phase9_scientific_audit.json` or ML Lab tab for quantitative Q&A reference.

## 1. Act-by-Act Walkthrough

### Act 1 — Executive Framing & Intelligence Dashboard (`/`, `0:00–1:30`)
- Point to the operational banner (`IBM AML HI-Small`, `5,078,345` compiled transactions -> `100,000` operational held-out slice, `77,839` accounts, `10,454` flagged alerts by active `one_class_svm-tier3_graph`).
- Highlight **Midnight Navy & Cream** theme parity by toggling **Cream** in the header and switching back to **Midnight**, showing the anchored Deep Navy sidebar (`#0D1C42`) and WCAG AA legibility.
- Emphasize score governance: *anomaly indicators require human investigation, never autonomous accusation.*

### Act 2 — Chronological Replay & Transaction Monitor (`/transactions`, `1:30–2:45`)
- Show server-paginated ledger (`100,000` transactions) with canonical `BankCode:AccountNumber` IDs and original payment currency (`US Dollar`, `Euro`, `Bitcoin`, `Cheque`, `ACH`).
- Click **Create Replay Session** (`50x`), start replay, and point out live progress + alerts feed updating via Supabase Realtime without full-page reload.
- Click **Inspect** on a high-risk transfer to show raw decision margin, composite `0–100` risk index, and `Calibrated Probability: N/A`.

### Act 3 — 3D WebGL ↔ 2D Forensic Graph Workspace (`/graph`, `2:45–4:15`)
- Inspect the 3D force-directed transaction cluster (`300` bounded nodes, `275` edges, Louvain communities `CL-0001..`).
- Click a flagged hexagon node, trigger **+1 Hop Expand** and **Focus Mode**, then scrub the **Historical Timeline Cutoff** to prove causal edge exclusion (future edges disappear).
- Toggle seamlessly from **3D WebGL** -> **2D Forensic (Cytoscape)** -> **Table View** while preserving selected entity state and active filters.

### Act 4 — Three-Layer Explainable AI & Human Review (`/alerts` -> `/accounts`, `4:15–5:30`)
- Open an alert's **XAI & Verify** drawer and walk cleanly through the three separate evidence cards:
  1. **Layer 1 Statistical:** Robust z-score & percentile deviation against account/training baseline.
  2. **Layer 2 Model-Specific:** Exact `OneClassSVM` `decision_function` margin deltas under counterfactual median perturbation (plus on-demand `KernelSHAP` when triggered).
  3. **Layer 3 Graph:** Causal 1-hop counterparties and community membership.
- Submit an analyst disposition (`Needs Further Investigation`) and point out the `Account Takeover` caveat banner in `/accounts` noting that IBM AML lacks device/IP telemetry.

### Act 5 — Persistent Dossier, PDF Report & ML Laboratory (`/investigations` & `/ml-lab`, `5:30–7:30`)
- Escalate or open a case dossier in `/investigations`, show immutable `Audit Timeline`, add a note revision, generate a versioned **ReportLab PDF** saved in private Supabase Storage with SHA-256 verification.
- Switch to `/ml-lab` to show the unbiased chronological comparison (`EXP-A` -> `EXP-B` -> `EXP-C` + `Isolation Forest` & `LOF`), PR-AUC vs ROC-AUC lift (`+0.153` AUC, `0.003` Top-1000 Precision), and honest calibration-drift disclosure.
