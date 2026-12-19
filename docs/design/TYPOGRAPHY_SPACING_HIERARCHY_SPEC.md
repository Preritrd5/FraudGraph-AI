# FraudGraph AI — Typography, Spacing & Visual Hierarchy Specification

**Document ID:** `FG-DESIGN-09`

---

## 1. Type Stack & Numeric Discipline

| Role | Font Family | Weights Loaded | CSS Variable | Usage Rule |
|---|---|---|---|---|
| **Display & Headings** | `Outfit` | `400, 500, 600, 700, 800` | `--font-heading` | `h1`–`h4`, modal titles, panel titles, `-0.015em` tracking |
| **Interface & Prose** | `Inter` | `400, 500, 600, 700` | `--font-body` | Navigation items, labels, investigator notes, descriptions (`max-w-[672px]`) |
| **Telemetry & Identifiers** | `JetBrains Mono` | `400, 500, 600` | `--font-mono` | Amounts, anomaly scores, SHA-256 digests, canonical `bank:account` IDs (`tabular-nums` enforced) |

## 2. Spacing Rhythm (Strictly 4px-Divisible)

- Section vertical spacing inside workspaces: `20px`–`24px` (`space-y-5` / `space-y-6`).
- Grid card gutters: `16px`–`20px` (`gap-4` / `gap-5`).
- Inline filter / action bar gaps: `8px`–`12px` (`gap-2` / `gap-2.5` / `gap-3`).
- Panel padding: `16px` mobile (`p-4`), `24px` desktop (`sm:p-6`); dense sub-cards inside metrics/inspector use `10px`–`12px`.
- Table cells: `h-11` (`44px`) header height, `px-4 py-3` body cells for scanability.
