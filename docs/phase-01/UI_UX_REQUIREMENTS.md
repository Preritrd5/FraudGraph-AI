> **[Design System Supersession Note — Historical Artifact]:** Phase 1–3 Obsidian/Arctic or Graphite palette notes are superseded by the final authoritative **Midnight Navy & Cream** palette (`#010736`, `#0D1C42`, `#22396F`, `#FCF1D0`) and Master Design System in [docs/design/FINAL_BRAND_COLOR_SYSTEM.md](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/FINAL_BRAND_COLOR_SYSTEM.md).

# FraudGraph AI — UI/UX Requirements Specification

**Document ID:** `FG-DOC-07`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  

---

## 1. Visual Direction & Brand Identity

FraudGraph AI adopts an enterprise **Financial Intelligence Command Center** design language built around analytical precision, high-density clarity, and forensic focus—never generic SaaS templates or decorative "AI slop."

Two first-class themes must be supported across every page, chart, table, and 2D/3D graph (`UX-01`, `UX-02`):
1. **Obsidian Intelligence (Dark Mode):** Deep obsidian surfaces, crisp hairlines, disciplined slate/graphite elevation layers, luminous precision accents for telemetry and risk tiers, zero neon bloom clutter.
2. **Arctic Intelligence (Light Mode):** High-clarity architectural daylight surfaces, crisp ink contrast, subtle tonal card separation without muddy grey backgrounds, accessible risk semantics.

*(Exact hex/HSL color tokens, typography scale, and spacing tokens will be finalized in **Phase 3: Premium UI/UX Blueprint & Project Initialization**.)*

---

## 2. Mandatory UI/UX Requirements (`UX-01` to `UX-20`)

| Req ID | Requirement | Specification |
|---|---|---|
| **UX-01** | Distinctive enterprise identity | Cohesive Financial Intelligence Command Center layout with domain-authentic investigative workflows (alert triage, graph canvas, case timeline, ML experiment matrix). |
| **UX-02** | Dual theme parity | Full **Obsidian Intelligence** (dark) and **Arctic Intelligence** (light) support across all 10 page groups, Plotly charts, Cytoscape 2D graphs, and Three.js 3D scenes, persisted via Supabase preferences. |
| **UX-03** | Immersive 3D + crisp 2D graph UX | High-precision 3D WebGL network exploration (`react-force-graph-3d`) paired with an analytical 2D forensic mode (`Cytoscape.js`) sharing state seamlessly. |
| **UX-04** | Page-specific bespoke layouts | Each of the 7 primary pages has a purpose-built spatial composition (e.g., 3-pane case workspace, split triage queue, full-bleed graph canvas with floating rails, structured ML experiment bench)—no repetitive identical card grids. |
| **UX-05** | Typography & tabular numeracy | Clear typographic hierarchy using monospace/tabular-numeral (`tabular-nums`) formatting for all transaction amounts, timestamps, scores, metrics, and Account IDs. |
| **UX-06** | Consistent spacing & alignment | Strict spatial grid discipline, aligned table baselines, consistent panel padding, and zero ragged card heights or floating orphans. |
| **UX-07** | Visual hierarchy | Primary operational status, severity, and score semantics (Anomaly Score vs. Risk Score vs. Calibrated Probability) visually distinguished without visual noise. |
| **UX-08** | Premium charts, tables & primitives | Powered by Plotly (interactive analytical charts), TanStack Table (sorting, filtering, pagination, column visibility), and Radix UI (accessible dialogs, popovers, tabs, tooltips, dropdowns). |
| **UX-09** | Sophisticated transitions & micro-interactions | Purposeful Motion transitions for drawers, mode switches, and live alert arrivals—strictly functional, snappy ($\le 200\text{–}300\text{ ms}$), and never blocking interaction. |
| **UX-10** | Contextual skeleton loading & progress | Content-matched skeletons (matching chart/table geometry to avoid CLS $\le 0.1$) and real progress telemetry for async ML training and SHAP computation. |
| **UX-11** | Multi-breakpoint responsiveness | Fully functional layouts across Desktop ($\ge 1280\text{px}$), Laptop ($1024\text{–}1279\text{px}$), Tablet ($768\text{–}1023\text{px}$), and Mobile ($375\text{–}767\text{px}$) with zero unintended horizontal overflow. |
| **UX-12** | Touch-friendly controls | Minimum $44 \times 44\text{px}$ touch targets on mobile/tablet controls and pinch/pan support on 2D/3D graph canvases. |
| **UX-13** | Keyboard accessibility | Full keyboard operability (`Tab`, `Enter`, `Escape`, arrow navigation in tables/menus), plus accessible search/jump selectors as alternatives to 3D mouse raycasting. |
| **UX-14** | Reduced-motion support | Respect OS `prefers-reduced-motion: reduce` and in-app reduced-motion toggle (`PG-09`) by disabling decorative motion, 3D edge particle animations, and auto-orbiting cameras. |
| **UX-15** | WCAG 2.2 AA contrast & non-color cues | Minimum 4.5:1 text contrast and 3:1 UI contrast in both themes; risk tiers always pair color with text badges, icons, or stroke/shape patterns. |
| **UX-16** | Rendering & memory optimization | Lazy-load heavy WebGL/Plotly bundles, cap default graph budgets, and dispose WebGL/Cytoscape resources on route leave. |
| **UX-17** | Honest data & empty/error states | Clear empty states, WebGL-fallback notices, dataset-limitation disclosures (AML vs. general fraud; ATO proxy disclaimer), and zero placeholder/dummy charts. |
| **UX-18** | Navigation & spatial context | Persistent sidebar/command-bar navigation with breadcrumbs, active dataset/model indicator pill, and Realtime connection status indicator. |
| **UX-19** | Investigation workflow continuity | One-click contextual pivots across pages (e.g., *Inspect in Graph*, *View Account Profile*, *Explain Score*, *Escalate to Case*) preserving query context in URL parameters. |
| **UX-20** | Strict anti-pattern avoidance | Explicitly prohibit repetitive KPI-card templates, rainbow gradients, heavy blurred glassmorphism over dense data, gratuitous bounce/pulse animations, and unverified visual claims. |

---

## 3. Navigation & Cross-Page Investigation Flow

```
Intelligence Dashboard (PG-01)
   ├──► Transaction Monitor (PG-02) ──► [XAI Drawer] ──► Escalate to Case (PG-06)
   ├──► Suspicious Activity Alerts (PG-05) ───────────► Escalate to Case (PG-06)
   ├──► Graph Intelligence (PG-03: 2D/3D) ──► Account Intelligence (PG-04) ──► Case (PG-06)
   └──► Machine Learning Laboratory (PG-07) ──► [Active Model Promoted] ──► PG-01 / PG-02
```
