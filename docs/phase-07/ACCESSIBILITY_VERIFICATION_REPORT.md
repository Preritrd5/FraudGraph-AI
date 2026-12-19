# FraudGraph AI — Phase 7 Accessibility Verification Report

**Phase:** 7/10 — Advanced 2D/3D Visualization & Experience Refinement  
**Primary Modes:** `3D WebGL` (`Three.js`), `2D Canvas` (`Cytoscape.js`), & `Accessible Relationship Table`

---

## 1. Accessible Multi-Modal Graph Parity

Because GPU-accelerated WebGL `<canvas>` elements cannot expose native DOM semantics for screen readers or keyboard tabbing, Phase 7 treats **Accessible Mode Parity** as a first-class workspace mode rather than a degraded afterthought:

1. **Full-Feature Accessible Table View (`viewMode === "table"`):** Renders the exact filtered, hovered, and expanded subgraph accounts & directed edges in structured semantic `<table>` elements with keyboard row selection directly synchronizing the right-hand Account/Edge Inspector drawer.
2. **Non-Color Node Shape & Risk Cueing:**
   - 2D Cytoscape encodes seed vs high-risk vs baseline nodes by distinct shapes (`diamond`, `hexagon`, `ellipse`) in addition to high-contrast Obsidian/Arctic palettes.
   - All Inspector panels pair risk hues with `RiskIndicator` badges & monospaced severity scores.
3. **Reduced-Motion & WebGL Fallback Parity:** Respects `reduced_motion` cleanly by disabling force particles (`linkDirectionalParticles = 0`) and switches automatically off broken WebGL contexts.

---

## 2. Runtime Verification Scope Note

Keyboard navigation traversal checks inside live Playwright + screen-reader / Axe-Core validation are recorded as `DEFERRED — PENDING USER TESTING PHASE`.
