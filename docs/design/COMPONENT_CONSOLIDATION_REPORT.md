# FraudGraph AI — Component Consolidation & Primitive Standardization

**Document ID:** `FG-DESIGN-07`

---

## 1. Core Shared Primitives

| Primitive | Key Improvements Implemented | Source |
|---|---|---|
| **`Button` + `buttonVariants`** | Exported SSR/Client-safe `buttonVariants()` variant styling helper (eliminated invalid `<Link><Button>` nested interactives); added explicit `sm (32px)`, `md (40px)`, `lg (44px)`, `icon (40x40)`, `icon-compact (36x36)` sizes + automatic `max-md:min-h-[44px]` touch compliance | [Button.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/Button.tsx) |
| **`Input` & `SearchInput`** | Standardized `h-10` (`40px`), `rounded-[8px]`, `border-[var(--border-interactive)]`, accessible focus outlines | [Input.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/Input.tsx) |
| **`PageHeader`** | Created reusable page title/description/action bar component replacing ad-hoc heading flex blocks across all 7 workspace pages and settings | [PageHeader.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/PageHeader.tsx) |
| **`SurfacePanel`** | Unified `rounded-[16px]`, subtle border hierarchy, uniform `px-4 sm:px-6 py-4` panel headers, `p-4 sm:p-6` bodies (`compact` option for dense graph controls) | [SurfacePanel.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/SurfacePanel.tsx) |
| **`DataTableFoundation`** | Added `rounded-[16px]` outer frame, `h-11` uppercase table headers, comfortable `px-4 py-3 text-sm` row rhythm, and `hidePagination?: boolean` prop so server-paginated tables never double-render footer controls | [DataTableFoundation.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/DataTableFoundation.tsx) |
| **`ModalAndDrawer`** | Standardized `rounded-[16px]` modals, `p-4 sm:p-6`, `max-h-[90dvh]`, semantic z-index overlays (`--z-modal-backdrop`, `--z-modal`, `--z-drawer`) | [ModalAndDrawer.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/ModalAndDrawer.tsx) |
| **`Badge` & `RadixControls`** | Enforced pill geometry (`rounded-full`) on status chips; refined Radix Switch to crisp `20px` thumb inside `44x24px` pill track | [Badge.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/Badge.tsx), [RadixControls.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/RadixControls.tsx) |
