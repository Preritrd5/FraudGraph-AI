# FraudGraph AI — Reference Design System Adaptation & Scope Governance

**Document ID:** `FG-DESIGN-03`  
**Subject:** Structured adoption of enterprise design engineering patterns while preserving 100% of FraudGraph AI's domain architecture and authoritative **Midnight Navy & Cream** brand identity.

---

## 1. Reference Transfer Summary

| Design System Layer | Adopted Engineering Standard | Domain Adaptation for FraudGraph AI |
|---|---|---|
| **Typography Scale** | `Outfit` display (`400..800`), `Inter` body (`400..700`), `JetBrains Mono` metrics (`400..600`, `tabular-nums`) | Configured cleanly in [layout.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/layout.tsx) and `@theme inline` in [globals.css](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/globals.css); tight `-0.015em` tracking on headings |
| **Brand Color System** | Not transferred (reference palette rejected in favor of FraudGraph AI brand) | Strictly preserved Color Hunt Midnight Navy & Cream (`#010736`, `#0D1C42`, `#22396F`, `#FCF1D0`) under **Midnight Intelligence** (dark) & **Cream Intelligence** (light) |
| **Shell Geometry** | Fixed `256px` (`w-64`) sidebar with `72px` collapsed state, `64px` (`h-16`) flat header without excessive blur, single content padding container | Implemented in [CommandCenterShell.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/layout/CommandCenterShell.tsx) (`px-4 md:px-6 lg:px-10`) so inner pages no longer add double horizontal padding |
| **Control Standardization** | Explicit `4px` spacing grid, unified `40px` (`h-10`) inputs/selects/buttons, `32px` compact toolbar buttons, `8px` (`rounded-[8px]`) control radius, `16px` (`rounded-[16px]`) panel radius | Applied across [Button.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/Button.tsx), [Input.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/Input.tsx), [SurfacePanel.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/SurfacePanel.tsx), [DataTableFoundation.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/DataTableFoundation.tsx) |
| **Authentication Layout** | Asymmetric split workspace (`46% / 54%`), centered `460px` card, mobile top brand strip | Implemented in [AuthShell.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/layout/AuthShell.tsx) for `/login`, `/register`, `/forgot-password` |
| **Layering & Scrollbars** | Semantic CSS z-index tokens (`0..200`) and thin `6px` custom scrollbars | Defined in [tokens.css](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/styles/tokens.css) and [globals.css](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/globals.css) |

## 2. Explicit Scope Exclusions & Justified Deviations

- **Zero Unrelated Domain Leakage:** No reference SaaS billing modules, Super Admin tenant portals, unrelated routes, or reference auth logic were copied.
- **Persistent Sidebar Contrast in Light Mode:** Rather than switching the navigation sidebar to white in light mode, `.surface-navy-sidebar` maintains `#0D1C42` Deep Navy with `#FCF1D0` typography across both dark and light modes, delivering unmistakable executive brand anchoring.
- **Touchable Viewport Accessibility:** Unlike restrictive `user-scalable=no` viewport tags, `export const viewport` explicitly allows pinch zoom (`WCAG 2.2 AA`).
- **44px Mobile Hit Targets:** On viewports `< 768px` (`max-md:min-h-[44px]`), all buttons expand touch area to ≥ 44px without inflating desktop toolbar density.
