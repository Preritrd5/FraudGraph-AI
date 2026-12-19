# FraudGraph AI — Non-Functional Requirements & Quality Targets

**Document ID:** `FG-DOC-03`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  
**Status:** Proposed Engineering Targets (To Be Benchmarked in Phase 9)  

---

## 1. Purpose & Measurement Disclaimer

This document establishes measurable engineering quality targets, reliability constraints, scalability envelopes, and verification protocols for FraudGraph AI.

> [!NOTE]
> All quantitative metrics below are **proposed engineering targets**, not achieved results. No performance target may be claimed as achieved until verified through controlled benchmarking in Phase 9 under documented hardware, dataset, and graph-size conditions.

---

## 2. Core Quality & Integrity Targets

| Req ID | Quality Metric | Proposed Target | Verification Method |
|---|---|---|---|
| **NFR-01** | Functional controls | 100% of implemented UI controls perform real actions | Playwright E2E interaction audit across all 7 primary + 3 supporting pages |
| **NFR-02** | Dummy production features | Zero | Codebase & UI audit; every route/button wired to live backend/DB |
| **NFR-03** | Fabricated ML predictions | Zero | Backend inference audit verifying `OneClassSVM` / `Joblib` artifact provenance |
| **NFR-04** | Fabricated analytics | Zero | SQL/API reconciliation verifying dashboard KPIs match PostgreSQL/model tables |
| **NFR-05** | Broken navigation | Zero | Automated Playwright link & route crawler (200/expected auth redirects only) |
| **NFR-06** | Known application console errors | Zero | Playwright browser console & uncaught pageerror listener during full E2E suite |
| **NFR-07** | Unintended horizontal overflow | Zero across all supported viewports | Automated Playwright layout bounding-box check (`scrollWidth <= clientWidth`) at 375px, 768px, 1280px, 1440px, 1920px |

---

## 3. Performance, Rendering & Web Vitals Targets

| Req ID | Metric | Proposed Target | Test Conditions & Measurement Method |
|---|---|---|---|
| **NFR-08** | UI animation performance | Target 60 FPS | Chrome DevTools Performance trace during page transitions, drawer slides, and table interactions on mid-range desktop/laptop |
| **NFR-09** | Supported 3D graph performance | Target 30–60 FPS | Chrome DevTools FPS meter on bounded subgraph budgets ($\le 500$ nodes, $\le 1{,}500$ edges default; stress-tested up to $1{,}500$ nodes) with WebGL2 enabled |
| **NFR-10** | Lighthouse Performance score | Target 90+ on representative non-3D pages | Lighthouse CLI/CI audit in production build (`next build && next start`) on Dashboard, Alerts, Account Intelligence, and Case Workspace |
| **NFR-11** | Lighthouse Accessibility score | Target 95+ across all primary pages | Lighthouse accessibility audit + `axe-core` automated checks |
| **NFR-12** | Accessibility standard | WCAG 2.2 Level AA | Contrast ratio ($\ge 4.5:1$ normal text, $\ge 3:1$ large text/UI), keyboard navigation, focus indicators, `prefers-reduced-motion`, ARIA semantics |
| **NFR-13** | Largest Contentful Paint (LCP) | Target $\le 2.5$ seconds | Lighthouse / Web Vitals measurement on production build under standard broadband simulation on non-3D pages |
| **NFR-14** | Cumulative Layout Shift (CLS) | Target $\le 0.1$ | Lighthouse / Web Vitals measurement using dimension-matched skeletons and explicit chart/graph container heights |
| **NFR-15** | Interaction to Next Paint (INP) | Target $\le 200$ milliseconds | Chrome DevTools / Web Vitals responsiveness testing for filter updates, sorting, tab switches, and node selection |

---

## 4. Scalability, ML Latency & Backend Operational Targets

| Req ID | Dimension | Proposed Engineering Target | Boundary & Notes |
|---|---|---|---|
| **NFR-16** | Single-transaction inference latency | Target $\le 50\text{ ms}$ p95 (excluding network RTT and on-demand Kernel SHAP) | Evaluated on active `OneClassSVM` pipeline with precomputed/cached account & graph state |
| **NFR-17** | Batch scoring & replay throughput | Target $\ge 500$ transactions/sec for pre-featurized batch inference | Measured via Pytest benchmark suite on representative hardware |
| **NFR-18** | Bounded graph query latency | Target $\le 500\text{ ms}$ p95 for $k$-hop neighbourhood ($\le 500$ nodes) | NetworkX / indexed PostgreSQL query with strict `max_nodes` and `max_edges` caps |
| **NFR-19** | On-demand XAI explanation latency | Statistical deviations $\le 50\text{ ms}$; constrained Kernel SHAP $\le 3\text{–}5\text{ s}$ | Uses summarized background ($K \le 30$) and capped `nsamples`; asynchronous/cached per transaction |
| **NFR-20** | Responsive layout & theme consistency | All supported viewports (375px mobile, 768px tablet, 1024px–1920px+ desktop) in both Obsidian & Arctic themes | Verified visually and via Playwright viewport matrix |

---

## 5. Representative Benchmarking Conditions (To Be Finalized in Phase 2 & Executed in Phase 9)

To ensure honest, reproducible benchmarking, Phase 9 verification must explicitly record:
1. **Hardware Profile:** CPU model/cores, system RAM, GPU/integrated graphics (WebGL renderer string), OS (`Windows` / Linux container).
2. **Dataset Slice Size:** Exact transaction row count and unique account count loaded into active operational PostgreSQL tables vs. offline ML evaluation partitions.
3. **Graph Size Envelopes:** Exact node and edge counts tested in 2D (`Cytoscape.js`) and 3D (`react-force-graph-3d`) during FPS profiling (e.g., 100 / 500 / 1,500 nodes).
4. **Network Profile:** Local loopback vs. hosted production latency separating API execution time from Supabase remote round-trip time.
5. **Browser Profile:** Chromium (Playwright/Lighthouse), Edge/Firefox smoke checks, and headless vs. hardware-accelerated GPU flags (noting WebGL software rendering caveats).
