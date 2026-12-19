# FraudGraph AI — Pre-Refinement Frontend Design Audit

**Document ID:** `FG-DESIGN-04`  
**Audit Method:** Live browser DOM inspection, bounding-box overlap sweeps across viewports, and full-page screenshot review of the Midnight Navy & Cream build prior to Master Refinement (`docs/design/evidence/before/desktop/`).

---

## 1. Audited Baseline Defects (Confirmed Before Remediation)

| Defect ID | Affected Route(s) | Observed Visual / Structural Defect | Evidence File |
|---|---|---|---|
| **`AUD-01`** | All pages (`CommandCenterShell`, `accounts`, `transactions`, `investigations`, `alerts`, `not-found`) | Interactive `<Link href=...><Button>` wrappers emitted nested `<a><button>` DOM nodes, failing HTML5 semantics and flagging overlapping interactive bounding rects at `768px` tablet width (`test_tablet_768` overlap guard). | [04-accounts-midnight.png](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/evidence/before/desktop/04-accounts-midnight.png) |
| **`AUD-02`** | `/` (Intelligence Dashboard) | `Account Tier Breakdown` `sm:grid-cols-3` sub-cards squeezed badge + numeric count horizontally (`6,114` wrapped awkwardly near borders at medium widths). | [01-dashboard-midnight.png](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/evidence/before/desktop/01-dashboard-midnight.png) |
| **`AUD-03`** | `/investigations` | Duplicate report trigger: BOTH `"Export PDF Report"` in case header AND `"Generate PDF"` inside the `Reports` tab triggered the identical `POST /reports` mutation; filter placeholder `"Case # or title..."` clipped at `w-36`. | [06-investigations-midnight.png](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/evidence/before/desktop/06-investigations-midnight.png) |
| **`AUD-04`** | `/transactions` | Duplicate pagination bars stacked on top of each other (`DataTableFoundation` internal `Previous / Next` above server `< Prev / Next >` pagination). Filter `<select>` used `h-8` while neighboring inputs varied. | [02-transactions-midnight.png](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/evidence/before/desktop/02-transactions-midnight.png) |
| **`AUD-05`** | `/graph` | Graph search input `"Focus account (bank:id)..."` truncated in `w-52` toolbar box; renderer toggle height mismatched neighboring selects (`h-8`). | [03-graph-3d-midnight.png](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/evidence/before/desktop/03-graph-3d-midnight.png) |
| **`AUD-06`** | `/ml-lab` | `Launch Controlled Experiment` 12-column single-row form squeezed `Experiment Name`, `Algorithm`, `Feature Tier`, and `Sample Budget` asymmetrically next to a misaligned inline CTA. | [07-ml-lab-midnight.png](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/evidence/before/desktop/07-ml-lab-midnight.png) |
| **`AUD-07`** | `/settings`, `/dev-viz-test`, `not-found` | Residual `"Command Foundation"` breadcrumb/copy mismatched header `"Intelligence Dashboard"`; browser requested `/favicon.ico` with no Next.js App Icon file present. | [08-settings-midnight.png](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/evidence/before/desktop/08-settings-midnight.png) |
| **`AUD-08`** | Global Layout & Primitives | Page titles duplicated manual header wrappers with inconsistent padding (`py-5 px-4` + inner panels), mixed `6px`/`8px`/`10px` radii on controls, legacy `IBM Plex Sans`/`Space Grotesk` font pairing, and inconsistent `<select>` dimensions (`h-7`/`h-8` vs `h-9`/`h-10`). | `CommandCenterShell.tsx`, `tokens.css` |
