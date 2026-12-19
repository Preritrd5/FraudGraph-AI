# FraudGraph AI — Standardized Frontend Design System Specification

**Document ID:** `FG-DESIGN-05`  
**Scope:** Canonical CSS tokens, typography, spacing, dimensions, elevation, radii, and layer hierarchy.

---

## 1. Typography System

- **Headings (`--font-heading`):** `Outfit` (weights `400`, `500`, `600`, `700`, `800`), letter-spacing `-0.015em`.
- **Body & UI Controls (`--font-body` / `--font-sans`):** `Inter` (weights `400`, `500`, `600`, `700`).
- **Financial Numerals, Accounts &Hashes (`--font-mono`):** `JetBrains Mono` (weights `400`, `500`, `600`), enforced `font-variant-numeric: tabular-nums` so currency columns and metric strip deltas align vertically.
- **Heading Primitives:** Reusable [PageHeader.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/PageHeader.tsx) constrains descriptions to `max-w-[672px]` (`42rem`), applies `mb-6`, and stacks action pills cleanly on `< 768px`.

## 2. Spacing & Radius Grammar (`tokens.css`)

- **4px Modular Grid:** `--space-1` (`4px`), `--space-2` (`8px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-5` (`20px`), `--space-6` (`24px`), `--space-8` (`32px`), `--space-10` (`40px`), `--space-12` (`48px`).
- **Radii Hierarchy:**
  - Controls / Buttons / Inputs / Selects: `--radius-control` (`8px`)
  - Navigation Items & Alerts: `--radius-medium` (`10px`)
  - Toasts & Banners: `--radius-large` (`12px`)
  - Content Panels, Dialogs & Tables: `--radius-card` (`16px`)
  - Status Badges & Switches: `--radius-full` (`9999px`)

## 3. Component Dimensions

| Component | Height / Width | Source |
|---|---|---|
| Top Global Header | `64px` (`h-16`), opaque `--bg-header` | [CommandCenterShell.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/layout/CommandCenterShell.tsx) |
| Desktop Navigation Sidebar | `256px` (`w-64`) expanded / `72px` collapsed | `CommandCenterShell.tsx` |
| Mobile Navigation Drawer | `min(310px, 85vw)` slide-out drawer | `CommandCenterShell.tsx` |
| Standard Primary/Form Controls (`Button md`, `Input`, `<select>`) | `40px` (`h-10`) | [Button.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/Button.tsx), [Input.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/Input.tsx) |
| Compact Toolbar Actions (`Button sm`, header toggles) | `32px`–`36px` (`h-8` / `h-9`), auto-expanding to `44px` on `< md` touchports | `Button.tsx` |
| Large Form CTAs (`Button lg`) | `44px` (`h-11 px-8`) | `Button.tsx` |
| Scrollbar Track | `6px` width/height, transparent track, `--border-interactive` rounded thumb | [globals.css](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/globals.css) |

## 4. Semantic Z-Index Hierarchy

- `--z-base: 0` -> Content & cards
- `--z-sidebar: 10` -> Sticky sidebar navigation
- `--z-header: 40` -> Sticky top breadcrumb & search bar
- `--z-drawer: 50` -> Mobile sidebar & alert/tx detail drawers
- `--z-modal-backdrop: 100` -> Modal backdrop scrim (`bg-[var(--bg-overlay)]`)
- `--z-modal: 110` -> Active Radix dialogs
- `--z-toast: 200` -> Transient notifications ([FeedbackStates.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/FeedbackStates.tsx))
