> **[Design System Supersession Note — Historical Artifact]:** The Obsidian/Arctic brand palette below was later superseded by the final authoritative **Midnight Navy & Cream** system (`#010736`, `#0D1C42`, `#22396F`, `#FCF1D0` — **Midnight Intelligence** / **Cream Intelligence**) and Master Frontend Design System Refactor documented in [FINAL_BRAND_COLOR_SYSTEM.md](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/FINAL_BRAND_COLOR_SYSTEM.md) and [DESIGN_SYSTEM_SPECIFICATION.md](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/DESIGN_SYSTEM_SPECIFICATION.md).

# FraudGraph AI — Brand Identity Specification

**Document ID:** `FG-P3-DOC-02`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  
**Visual Direction:** **Financial Intelligence Command Center**  

---

## 1. Brand Positioning & Voice

**FraudGraph AI** is an enterprise financial intelligence and forensic graph investigation platform engineered for clarity under pressure. Its visual identity projects:
- **Analytical Precision:** Sharp borders, crisp tabular numeracy, structured spatial density, and zero decorative clutter.
- **Forensic Trustworthiness:** Authentic uncertainty communication, transparent score semantics, and disciplined risk encoding (never sensationalist neon or alarmist gimmicks).
- **Graph-Native Intelligence:** Every brand element echoes directed financial topologies, nodes, edges, and decision boundaries.

---

## 2. Logo & Scalable Vector Mark (`FraudGraphMark`)

The FraudGraph AI emblem combines an **octagonal security shield / hyperplane frame** with a **3-node directed graph motif** (two outer normal counterparty nodes connected via directed edges to an illuminated central focal hub).

- **Geometric Rules:**
  - `viewBox="0 0 32 32"`, 2px crisp stroke weight (`strokeLinecap="round"`, `strokeLinejoin="round"`).
  - Outer octagonal containment communicates analytical boundary / One-Class SVM containment.
  - Central focal node uses primary accent (`#38BDF8` in Obsidian / `#2563EB` in Arctic), paired with secondary teal (`#14B8A6` / `#0D9488`) peripheral nodes and directional vectors.
  - Implemented as an accessible inline SVG component (`<FraudGraphLogo />`) + favicon/app icon (`frontend/public/brand-mark.svg`) scaling crisply from `16px` favicon to `64px` splash header.
- **Wordmark:** `FraudGraph` in tight-tracked semibold (`-0.02em`) paired with `AI` in a subtle monospace command badge (`IBM Plex Mono` / `Geist Mono`), maintaining clear separation from operational navigation items.

---

## 3. Visual Anti-Patterns Strictly Prohibited
- Generic SaaS hero gradients, rainbow accent borders, or floating blobs.
- Heavy frosted-glass (`backdrop-blur-xl`) over dense financial tables or charts.
- Oversized promotional headings wasting analytical viewport height.
- Decorative pulsing/bouncing animations on static KPI elements.
