# FraudGraph AI — Responsive Design Specification

**Document ID:** `FG-P3-DOC-06`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  

---

## 1. Mobile-First Breakpoint Matrix

| Viewport Class | Representative Widths | Navigation Shell | Content Grid Strategy | Tables & Charts | 2D / 3D Graph |
|---|---|---|---|---|---|
| **Smartphone (Compact–Large)** | `320px`, `360px`, `390px`, `430px` | Hidden desktop rail; top hamburger opens accessible Radix slide-over drawer (`280px`) | Single-column (`grid-cols-1`, `12px` outer padding); bottom sheets for inspectors | Deliberate horizontal scroll inside table wrapper (`overflow-x-auto`) with sticky primary ID; full-width responsive Plotly | Bottom-sheet controls, `>=44px` touch buttons, capped nodes (`<=250`), auto 2D Cytoscape fallback if WebGL constrained |
| **Tablet** | `768px` | Top bar + slide-over nav drawer (`16px` padding) | 2-column asymmetric splits stack to `1–2` cols; Case 3-pane switches to tabbed view | Contained horizontal table scroll + responsive Plotly resize | Collapsible filter/inspector drawers |
| **Laptop** | `1024px`, `1280px` | Collapsible rail defaults to `68px` compact or `248px` expanded | Full 12-col grid (`16px` gutter) | Side-over drawers (`440px`) without cramping main ledger | `75%+` canvas area + floating toggles |
| **Desktop / Large Workspace** | `1440px`, `1920px` | `248px` expanded sidebar + `56px` top bar | 12-col asymmetric command layout capped at `1680px` max width (`100%` on Graph Intel) | Full columns visible without horizontal scrolling | Full dual-rail workspace + fullscreen mode |

---

## 2. Hard Invariants Tested at Every Breakpoint
1. **Zero Unintended Horizontal Page Overflow:** `document.documentElement.scrollWidth <= window.innerWidth` verified via Playwright at `320px, 360px, 390px, 430px, 768px, 1024px, 1280px, 1440px, 1920px`.
2. **Minimum Touch Target Size:** Interactive mobile controls (`buttons`, `switches`, `nav links`, `close icons`) enforce `min-height: 44px; min-width: 44px` (or padding-expanded hit area) below `768px`.
3. **No Naive Shrinking:** Mobile layouts reorganize multi-pane workflows into prioritized vertical sections and bottom sheets rather than scaling down desktop proportions.
