# FraudGraph AI — Typography & Spacing System

**Document ID:** `FG-P3-DOC-04`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  

---

## 1. Typography System

### 1.1 Licensed Font Families (`next/font/google`)
- **Primary Interface Font:** **`Inter`** (SIL Open Font License 1.1) — neutral, razor-sharp legibility at `12px–14px` in dense financial interfaces.
- **Monospace & Numerical Font:** **`IBM Plex Mono`** (SIL Open Font License 1.1) — crisp tabular alignment (`font-variant-numeric: tabular-nums`) for currency amounts, timestamps, anomaly scores, risk indices, confusion matrices, and canonical Account IDs (`010:8000EBD30`).

### 1.2 Typography Scale & Semantic Roles

| Token Role | Font Family | Size / Line Height | Weight | Tracking | Usage |
|---|---|---|---|---|---|
| `display` | Inter | `28px / 34px` (`1.75rem`) | 600 | `-0.025em` | Auth/hero welcome header only (never wastes operational space) |
| `page-title` | Inter | `22px / 28px` (`1.375rem`) | 600 | `-0.02em` | Top header page title across 7 primary pages |
| `section-heading` | Inter | `16px / 22px` (`1rem`) | 600 | `-0.015em` | Analytical panel titles & workspace section headers |
| `subheading` | Inter | `14px / 20px` (`0.875rem`) | 500 | `-0.01em` | Sub-panel headers & drawer section labels |
| `body` | Inter | `14px / 21px` (`0.875rem`) | 400 | `0` | Investigator notes, descriptions, alert rationales |
| `table-cell` | Inter / IBM Plex Mono | `13px / 18px` (`0.8125rem`) | 400 / 500 | `0` | Dense ledger tables (`tabular-nums` forced on numbers) |
| `label` | Inter | `12px / 16px` (`0.75rem`) | 500 | `0.02em` | Form labels, table column headers, filter pills |
| `caption` | Inter | `11px / 15px` (`0.6875rem`) | 400 | `0.01em` | Helper text, disclaimers, chart axis ticks |
| `metric-kpi` | IBM Plex Mono | `24px / 28px` (`1.5rem`) | 600 | `-0.02em` | Headline numeric figures (`tabular-nums`) |
| `mono-id` | IBM Plex Mono | `12px / 16px` (`0.75rem`) | 500 | `0` | Canonical Account IDs, tx hashes, model version tags |

---

## 2. 4px-Based Spacing & Layout System

### 2.1 Spacing Scale
Strict `4px` base unit (`--space-1 = 4px`, `--space-2 = 8px`, `--space-3 = 12px`, `--space-4 = 16px`, `--space-5 = 20px`, `--space-6 = 24px`, `--space-8 = 32px`, `--space-10 = 40px`, `--space-12 = 48px`).

| Layout Token | Value | Purpose |
|---|---|---|
| `--sidebar-width-expanded` | `248px` | Desktop expanded navigation rail |
| `--sidebar-width-collapsed` | `68px` | Compact icon rail maximizing graph/table workspace |
| `--topbar-height` | `56px` | Context-aware top bar (breadcrumbs, telemetry, theme, user) |
| `--page-padding-desktop` | `24px` (`16px` tablet, `12px` mobile) | Outer workspace breathing room |
| `--panel-padding` | `16px` (`12px` dense / `20px` modal) | Internal card/panel padding |
| `--grid-gap` | `16px` | Consistent analytical bento/pane gutter |
| `--radius-sm` / `md` / `lg` | `4px` / `6px` / `8px` | Disciplined architectural corners (avoids bloated pill cards) |
| `--control-height-sm` / `md` | `32px` / `36px` (`44px` min touch on mobile) | Inputs, selects, toolbar buttons |
| `--drawer-width` | `440px` (`520px` XAI wide) | Slide-over Transaction/XAI inspection drawers |
| `--content-max-width` | `1680px` (`100%` on Graph Intelligence) | Prevents excessive line lengths on ultrawide displays |

### 2.2 Responsive Breakpoints
- `xs`: `320px–479px` (Mobile compact; bottom sheets, 44px touch targets)
- `sm`: `480px–767px` (Large smartphone)
- `md`: `768px–1023px` (Tablet; slide-over navigation drawer, stacked panes)
- `lg`: `1024px–1279px` (Laptop; collapsible 68px rail + 2-col analytical grid)
- `xl`: `1280px–1535px` (Desktop command center)
- `2xl`: `>= 1536px` (Large analytical workspace)
