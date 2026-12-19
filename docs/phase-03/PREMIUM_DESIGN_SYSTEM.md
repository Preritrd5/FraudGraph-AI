> **[Design System Supersession Note — Historical Artifact]:** The Obsidian/Arctic palette and legacy typography described in this Phase 3 document were superseded by the final **Midnight Navy & Cream** palette (`#010736`, `#0D1C42`, `#22396F`, `#FCF1D0`) and `Outfit`/`Inter`/`JetBrains Mono` stack in [DESIGN_SYSTEM_SPECIFICATION.md](file:///C:/Users/Ananya/FraudGraph-AI/docs/design/DESIGN_SYSTEM_SPECIFICATION.md).

# FraudGraph AI — Premium Design System Blueprint

**Document ID:** `FG-P3-DOC-01`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  

---

## 1. Design Philosophy: Financial Intelligence Command Center

FraudGraph AI's design system rejects decorative templates in favor of a disciplined, information-dense forensic workstation inspired by institutional risk-intelligence platforms:

1. **Hairline Elevation Over Drop-Shadow Bloat:** Depth comes from intentional surface stepping (`--bg-app` $\rightarrow$ `--bg-surface` $\rightarrow$ `--bg-elevated`) and crisp `1px` structural borders (`--border-primary`), reserving subtle elevation shadows strictly for popovers, modals, and floating graph toolbars.
2. **Asymmetric Information Hierarchy:** Primary views never collapse into uniform grids of identical KPI cards. Each page uses bespoke spatial composition suited to its investigative task (e.g., command-center split feed on Dashboard; dense virtualized ledger + XAI drawer on Monitor; full-bleed canvas + collapsible rails on Graph Intelligence; 3-pane workbench on Case Workspace).
3. **Score Semantics Clarity:** Every prediction display visually separates **Raw Anomaly Score** (`OneClassSVM` hyperplane distance), **Composite Risk Score** (`0–100` triage index), and **Calibrated Probability** (`N/A` unless validation-calibrated), preventing dangerous statistical misinterpretation.
4. **Honest Phase Boundaries:** Controls visible in the Phase 3 application shell correspond strictly to working foundational capabilities (theme toggle, sidebar collapse, live `/api/v1/health` telemetry, design system interactive showcase, and isolated dev-only 2D/3D feasibility test). Scheduled Phase 4–8 modules are cleanly documented in navigation metadata without fake data or misleading active buttons.

---

## 2. Design System Architecture Cross-References

- **Brand Identity & Logo:** [BRAND_IDENTITY.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-03/BRAND_IDENTITY.md)
- **Obsidian & Arctic Color Tokens:** [THEME_AND_COLOR_TOKENS.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-03/THEME_AND_COLOR_TOKENS.md)
- **Typography & 4px Grid:** [TYPOGRAPHY_AND_SPACING_SYSTEM.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-03/TYPOGRAPHY_AND_SPACING_SYSTEM.md)
- **Reusable Component States:** [COMPONENT_LIBRARY_SPECIFICATION.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-03/COMPONENT_LIBRARY_SPECIFICATION.md)
- **All 7 Page + Supporting Blueprints:** [PAGE_DESIGN_SPECIFICATIONS.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-03/PAGE_DESIGN_SPECIFICATIONS.md)
- **2D/3D Graph & Plotly Standards:** [2D_3D_VISUALIZATION_BLUEPRINT.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-03/2D_3D_VISUALIZATION_BLUEPRINT.md)
- **Motion & Micro-Interactions:** [ANIMATION_AND_INTERACTION_SYSTEM.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-03/ANIMATION_AND_INTERACTION_SYSTEM.md)
- **WCAG 2.2 AA Standards:** [ACCESSIBILITY_STANDARDS.md](file:///c:/Users/Ananya/FraudGraph-AI/docs/phase-03/ACCESSIBILITY_STANDARDS.md)
