# FraudGraph AI — Accessibility Standards (WCAG 2.2 AA)

**Document ID:** `FG-P3-DOC-10`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  

---

## 1. Compliance Commitments (`NFR-11`, `NFR-12`)

| Standard Area | Requirement & Implementation | Verification Method |
|---|---|---|
| **Color Contrast** | Minimum `4.5:1` for normal text, `3:1` for large text (`>=18pt` / `14pt bold`) and UI components/graphics across both Obsidian & Arctic themes. Enforced dark text (`#080F1D`) on Obsidian `#38BDF8` buttons and `#0F766E` small-text teal in Arctic. | Automated contrast check + Lighthouse Accessibility (`>=95` target) |
| **Keyboard Operability** | 100% of navigation links, theme switcher, sidebar collapse, Radix dialogs/menus/tabs, table rows, and graph zoom/reset/node-select controls operable via `Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, and Arrow keys. | Playwright keyboard focus & tab-order tests |
| **Visible Focus Indicators** | High-contrast `2px solid var(--focus-ring)` with `2px` offset on `:focus-visible`; never suppressed with `outline: none`. | Visual screenshot & Playwright inspection |
| **Semantic HTML & Landmarks** | Single `<h1>` per view, logical `<h2>`/`<h3>` hierarchy, `<header>`, `<nav>`, `<main>`, `<aside>`, skip-to-main-content link. | DOM landmark & Lighthouse audit |
| **Non-Color Risk Encodings** | Every risk tier pairs semantic colors with text labels (`Low`, `Medium`, `High`, `Critical`), distinct Lucide icons, and distinct 2D node shapes/halos. | Component audit & visual inspection |
| **Accessible Graph & Chart Alternatives** | Node-jump search combobox & tabular node/edge view alongside 3D WebGL canvas; data-table toggles for Plotly charts. | Keyboard test & Playwright |
| **Reduced Motion** | Respects OS `prefers-reduced-motion: reduce` and explicit UI reduced-motion switch across CSS, Motion, and Three.js particles. | Playwright `reducedMotion: 'reduce'` check |
| **Touch Targets** | Minimum `44px x 44px` interactive hit areas on mobile/tablet viewports (`<768px`). | Responsive layout inspection |
