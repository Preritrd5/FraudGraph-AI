# FraudGraph AI — Final Brand Color System (Midnight Navy & Cream)

**Document ID:** `FG-DESIGN-01`  
**Status:** Authoritative Global Brand & Theme Standard  
**Color Hunt Reference:** `https://colorhunt.co/palette/0107360d1c4222396ffcf1d0`  
**Code Authority:** [tokens.css](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/styles/tokens.css), [palette.ts](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/lib/theme/palette.ts)

---

## 1. Authoritative Brand Palette

This four-color Midnight Navy & Cream palette supersedes all prior project palettes (Obsidian/Arctic, Graphite/Cyan, Teal/Orange, Charcoal/Ivory).

| Brand Role | HEX | CSS Variable | Responsibility |
|---|---|---|---|
| **Midnight Navy** | `#010736` | `--brand-midnight` | Dark application foundation, Graph canvas backdrop, Light primary typography |
| **Deep Navy** | `#0D1C42` | `--brand-navy` | Structural dark panels, permanent navigation sidebar (`#0D1C42` across both themes), PDF report header |
| **Royal Slate Blue** | `#22396F` | `--brand-slate` | Dark elevated surfaces, active sidebar pill fill, Light primary brand CTA fill |
| **Warm Cream** | `#FCF1D0` | `--brand-cream` | Dark primary typography, Dark primary CTA fill, Light Cream application ground |

## 2. Dual Theme Tokens

### Dark Mode Default — Midnight Intelligence (`[data-theme="obsidian"]` / `midnight`)
*Note: Underlying database keys `"obsidian"` and `"arctic"` are preserved inside PostgreSQL `user_preferences.theme` (`CHECK (theme IN ('obsidian', 'arctic'))`) for zero-breaking-change persistence.*

- `--bg-app`: `#010736` | `--bg-sidebar`: `#0D1C42` | `--bg-header`: `#0D1C42`
- `--bg-surface`: `#0D1C42` | `--bg-secondary`: `#14234D` | `--bg-elevated`: `#22396F`
- `--border-primary`: `#304777` | `--border-subtle`: `#1E3261` | `--border-interactive`: `#7186A9`
- `--text-primary`: `#FCF1D0` | `--text-secondary`: `#C1CBE0` | `--text-muted`: `#A9B8D2`
- `--accent-primary`: `#FCF1D0` | `--accent-primary-fg`: `#010736` | `--accent-primary-text`: `#ABD2FA`

### Light Mode — Cream Intelligence (`[data-theme="arctic"]` / `cream`)
- `--bg-app`: `#FCF1D0` | `--bg-sidebar`: `#0D1C42` (`.surface-navy-sidebar` pinned Deep Navy) | `--bg-header`: `#FFFCF4`
- `--bg-surface`: `#FFFCF4` | `--bg-secondary`: `#F5F0E5` | `--bg-elevated`: `#FFFFFF`
- `--border-primary`: `#D8D5CC` | `--border-subtle`: `#EAE5D9` | `--border-interactive`: `#71809C`
- `--text-primary`: `#010736` | `--text-secondary`: `#405170` | `--text-muted`: `#52617D`
- `--accent-primary`: `#22396F` | `--accent-primary-fg`: `#FCF1D0` | `--accent-primary-text`: `#22396F`

## 3. Semantic Risk & Analytical Chart Palettes

Semantic triage status colors are intentionally separated from brand surface tokens so high-density investigative charts and alerts remain unmistakable under both themes (`palette.ts`):

- **Low / Positive:** Dark `#86EFAC` (bg `rgba(134, 239, 172, 0.14)`), Light `#166534`
- **Medium / Warning:** Dark `#FCD34D` (bg `rgba(252, 211, 77, 0.14)`), Light `#92400E`
- **High Risk:** Dark `#FDBA74` (bg `rgba(253, 186, 116, 0.15)`), Light `#9A3412`
- **Critical Anomaly:** Dark `#FCA5A5` (bg `rgba(252, 165, 165, 0.16)`), Light `#B91C1C`
- **Info / Seed Highlight:** Dark `#ABD2FA`, Light `#22396F`
- **Multi-Model Chart Series:** Dark `["#FCF1D0", "#A3B9E6", "#ABD2FA", "#C4B5FD", "#FCD34D", "#FCA5A5"]`, Light `["#22396F", "#42629E", "#6D28D9", "#0F766E", "#92400E", "#B91C1C"]`

## 4. Brand Mark & Server PDF Reporting Alignment

- [brand-mark.svg](file:///C:/Users/Ananya/FraudGraph-AI/frontend/public/brand-mark.svg), [icon.svg](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/icon.svg), and [FraudGraphLogo.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/layout/FraudGraphLogo.tsx) render the geometric multi-hop graph brand crest in Midnight Navy `#010736`, Deep Navy `#0D1C42`, Royal Slate `#22396F`, and Warm Cream `#FCF1D0`.
- Server-side ReportLab PDF generation ([report_pdf.py](file:///C:/Users/Ananya/FraudGraph-AI/backend/app/services/report_pdf.py)) uses matching Midnight Navy (`#010736` / `#0D1C42`) banner headers and warm light paper tables (`#FFFCF4`) with high-contrast risk callouts (`#B91C1C` / `#92400E`).
