# FraudGraph AI — Global Color Palette Update Report

**Document ID:** `FG-DESIGN-02`  
**Scope:** Application-wide migration from legacy Obsidian/Arctic (`#090D16` / `#38BDF8` / `#F8FAFC`) and Charcoal/Ivory to the authoritative Midnight Navy & Cream palette (`#010736`, `#0D1C42`, `#22396F`, `#FCF1D0`).

---

## 1. Audited & Updated Surfaces

| Layer / Module | Files Updated | Verification Outcome |
|---|---|---|
| **CSS Design Tokens** | [tokens.css](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/styles/tokens.css), [globals.css](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/globals.css) | Replaced slate/emerald accents with `#010736`, `#0D1C42`, `#22396F`, `#FCF1D0`; added `.surface-navy-sidebar` so Cream Light Mode preserves a Deep Navy `#0D1C42` sidebar with `#FCF1D0` typography |
| **Chart & Graph Palettes** | [palette.ts](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/lib/theme/palette.ts) | Updated Plotly `getChartPalette()` and Three.js / Cytoscape `getGraphPalette()` across both themes |
| **Application Shell & Auth** | [CommandCenterShell.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/layout/CommandCenterShell.tsx), [AuthShell.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/layout/AuthShell.tsx), [FraudGraphLogo.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/layout/FraudGraphLogo.tsx), [brand-mark.svg](file:///C:/Users/Ananya/FraudGraph-AI/frontend/public/brand-mark.svg), [icon.svg](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/icon.svg) | Updated theme toggle labels (`Cream` / `Midnight`), breadcrumb/sidebar styling, SVG emblem |
| **UI Primitives** | `Button.tsx`, `Input.tsx`, `SurfacePanel.tsx`, `Badge.tsx`, `DataTableFoundation.tsx`, `ModalAndDrawer.tsx`, `FeedbackStates.tsx`, `RadixControls.tsx` | Zero hardcoded legacy emerald/teal/orange fills remaining in shared primitives |
| **Interactive PDF Export** | [report_pdf.py](file:///C:/Users/Ananya/FraudGraph-AI/backend/app/services/report_pdf.py) | Updated ReportLab dossier header and summary table fills to `#010736` / `#0D1C42` / `#22396F` / `#FFFCF4` |
| **Supabase Persistence Compat** | [202612130001_initial_schema.sql](file:///C:/Users/Ananya/FraudGraph-AI/supabase/migrations/202612130001_initial_schema.sql) | Preserved `CHECK (theme IN ('obsidian', 'arctic'))` constraint without destructive database schema alteration; mapped UI labels cleanly to `Midnight Intelligence (Dark)` and `Cream Intelligence (Light)` |

## 2. Visual & Automated Proof

- Live dark/light toggles (`data-theme="obsidian"` <-> `data-theme="arctic"`) verified across desktop (`1440x900`), tablet (`768x1024`), and mobile (`320x680`, `390x844`) in `docs/design/evidence/after/`.
- WCAG 2.2 AA contrast validated mathematically across all 18 primary/secondary/muted text pairs (`5.54:1` to `18.88:1`).
