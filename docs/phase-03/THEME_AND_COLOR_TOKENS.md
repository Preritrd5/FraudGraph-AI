> **[Design System Supersession Note — Historical Artifact]:** Token values below reflect the Phase 3 baseline and were superseded by the final authoritative **Midnight Navy & Cream** tokens in [tokens.css](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/styles/tokens.css) and [FINAL_BRAND_COLOR_SYSTEM.md](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/FINAL_BRAND_COLOR_SYSTEM.md).

# FraudGraph AI — Theme & Semantic Color Tokens

**Document ID:** `FG-P3-DOC-03`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  

---

## 1. Dual Theme Architecture

FraudGraph AI ships with two complete, synchronized semantic themes implemented via CSS custom properties on `<html data-theme="obsidian" | "arctic">`:
1. **Obsidian Intelligence (Dark Mode)** — Deep slate/navy forensic surfaces designed for extended low-glare analyst sessions.
2. **Arctic Intelligence (Light Mode)** — High-clarity architectural daylight surfaces designed for bright rooms, formal competition presentations, and print/report review.

System theme detection (`prefers-color-scheme`) is supported as an initial fallback when no explicit user preference is stored, and manual theme switching updates the active `<html data-theme>` attribute instantaneously (persisting to PostgreSQL `user_preferences` once Phase 4 auth is active, avoiding `localStorage` as a persistent DB substitute).

---

## 2. Foundational & WCAG 2.2 AA Verified Color Tokens

| Semantic Token | Obsidian Intelligence (Dark) | Arctic Intelligence (Light) | Contrast & Usage Rule |
|---|---|---|---|
| `--bg-app` | `#080F1D` | `#F1F5F9` | Root canvas background |
| `--bg-sidebar` | `#0C1524` | `#FFFFFF` | Navigation rail & primary drawers |
| `--bg-surface` | `#111C2E` | `#FFFFFF` | Primary analytical panels & tables |
| `--bg-elevated` | `#17243A` | `#F8FAFC` | Popovers, nested cards, hover rows, table headers |
| `--bg-overlay` | `rgba(4, 9, 20, 0.78)` | `rgba(15, 23, 42, 0.45)` | Modal/drawer scrims |
| `--border-primary` | `#26354B` | `#CBD5E1` | Structural 1px hairlines & panel dividers |
| `--border-subtle` | `#1B283C` | `#E2E8F0` | Inner table row dividers & subtle gridlines |
| `--text-primary` | `#F1F5F9` | `#0F172A` | Primary headings, body copy, financial figures ($\ge 14:1$ AA/AAA) |
| `--text-secondary` | `#94A3B8` | `#475569` | Metadata, labels, timestamps ($\ge 5.6:1$ dark / $7.5:1$ light) |
| `--text-muted` | `#64748B` *(large/disabled only)* / `#7E91AA` *(small)* | `#64748B` | Captions & disabled states |
| `--accent-primary` | `#38BDF8` | `#2563EB` | Primary actions, active nav indicator, focus highlights |
| `--accent-primary-fg` | `#080F1D` *(on `#38BDF8` = 8.7:1!)* | `#FFFFFF` *(on `#2563EB` = 5.17:1!)* | Button text on solid primary accent (WCAG AA compliant) |
| `--accent-secondary` | `#14B8A6` | `#0D9488` *(graphical)* / `#0F766E` *(small text = 5.4:1)* | Secondary graph/ML highlight & active telemetry |
| `--status-positive` | `#34D399` | `#047857` | Normal/verified/healthy indicators |
| `--status-warning` | `#F59E0B` | `#B45309` | Medium risk / boundary uncertainty / degraded warning |
| `--status-danger` | `#F87171` | `#DC2626` | High/Critical risk / alert / error states |

---

## 3. Domain-Specific Semantic Tokens (Risk, Charts, 2D/3D Graph)

Risk classifications **never** rely on color alone: every risk indicator pairs color tokens with explicit text labels (`Low`, `Medium`, `High`, `Critical`), icon geometry, or stroke/dash patterns.

| Risk Tier / Element | Obsidian Token | Arctic Token | Non-Color Secondary Cue |
|---|---|---|---|
| **Low Risk (`< 40`)** | `#34D399` (tint `rgba(52,211,153,0.12)`) | `#047857` (tint `rgba(4,120,87,0.09)`) | Circle node / `CheckCircle2` / solid thin border |
| **Medium Risk (`40–69.99`)** | `#F59E0B` (tint `rgba(245,158,11,0.14)`) | `#B45309` (tint `rgba(180,83,9,0.09)`) | Diamond / `AlertCircle` / dashed border |
| **High Risk (`70–84.99`)** | `#FB923C` / `#F87171` | `#EA580C` / `#DC2626` | Triangle / `AlertTriangle` / double border |
| **Critical Risk (`>= 85`)** | `#F87171` (ring `#FCA5A5`) | `#DC2626` (ring `#991B1B`) | Hexagon / `ShieldAlert` / outer halo ring |
| **Focus Ring (`--focus-ring`)** | `2px solid #38BDF8` (`offset 2px`) | `2px solid #2563EB` (`offset 2px`) | Visible high-contrast keyboard outline |
| **3D Scene Canvas** | `#060B16` | `#E8EFF7` | Subtle grid floor / high-contrast edge strokes |

Zero hardcoded hex values are permitted inside feature/UI components—all components reference CSS variables (`var(--bg-surface)`) mapped cleanly into Tailwind `@theme` utilities.
