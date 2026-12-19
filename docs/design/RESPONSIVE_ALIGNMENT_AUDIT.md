# FraudGraph AI — Cross-Viewport Responsive Geometry & Alignment Audit

**Document ID:** `FG-DESIGN-11`  
**Verification Evidence:** [phase10_regression_metrics.json](file:///C:/Users/Ananya/FraudGraph-AI/docs/phase-10/phase10_regression_metrics.json)  
**Breakpoints Audited:** `320px`, `390px` (Mobile), `768px` (Tablet), `1280px`, `1440px`, `1920px` (Desktop / Widescreen)

---

## 1. Automated DOM Geometry Sweep (`28` Route × Viewport Combinations)

Every viewport was evaluated programmatically in headless Chromium via `document.documentElement.scrollWidth <= window.innerWidth + 2` (`horizontal_overflow`) and pairwise interactive bounding-box intersection (`overlapping_interactive_controls`):

| Route | Viewports Tested | Horizontal Overflow Count | Interactive Control Overlaps | Visual Capture |
|---|---|---|---|---|
| **`/` (Dashboard)** | `320, 390, 768, 1280, 1440, 1920` | **0** (`scrollWidth === innerWidth`) | **0** | `dashboard-mobile-320.png`, `09-dashboard-mobile-390.png`, `09-dashboard-tablet-768.png`, `01-dashboard-midnight.png`, `01b-dashboard-cream.png`, `dashboard-desktop-1280.png`, `dashboard-desktop-1920.png` |
| **`/transactions`** | `320, 390, 768, 1280, 1440, 1920` | **0** | **0** | `02-transactions-midnight.png` |
| **`/graph`** | `1440` (3D WebGL & 2D Cytoscape) | **0** | **0** | `03-graph-3d-midnight.png`, `03b-graph-2d-midnight.png` |
| **`/accounts`** | `1440` | **0** | **0** | `04-accounts-midnight.png` |
| **`/alerts`** | `1440` (incl. open XAI drawer) | **0** | **0** | `05-alerts-xai-midnight.png` |
| **`/investigations`** | `320, 390, 768, 1280, 1440, 1920` | **0** | **0** | `06-investigations-midnight.png` |
| **`/ml-lab`** | `320, 390, 768, 1280, 1440, 1920` | **0** | **0** | `07-ml-lab-midnight.png` |
| **`/settings`** | `1440` | **0** | **0** | `08-settings-midnight.png` |

## 2. Specific Mobile / Tablet Refinements Confirmed

- **`768px` Tablet:** Replacing `<Link><Button>` with `<Link className={buttonVariants(...)}>` eliminated nested interactive bounding overlaps across header Sign In, Dashboard workspace CTAs, Accounts Graph links, Transaction Drawer links, and Investigation Case links.
- **`320px–390px` Mobile:** Drawer sidebar constrained to `w-[min(310px,85vw)]`, Account Tier Breakdown stacks cleanly (`grid-cols-1 xs:grid-cols-3`), and all mobile action buttons enforce `max-md:min-h-[44px]` hit areas without wrapping overflow.
