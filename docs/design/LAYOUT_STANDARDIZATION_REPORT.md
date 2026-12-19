# FraudGraph AI — Layout Standardization Report

**Document ID:** `FG-DESIGN-06`

---

## 1. Shell & Container Normalization

1. **Single Padding Owner (`CommandCenterShell.tsx`):** Eliminated nested horizontal paddings inside inner views. `<main id="main-workspace">` owns responsive padding (`px-4 md:px-6 lg:px-10 py-6 lg:py-8`), ensuring identical edge alignment from `Intelligence Dashboard` through `Profile & Preferences`.
2. **Header Simplification:** Upgraded sticky top bar to `h-16` (`64px`) with crisp solid `bg-[var(--bg-header)]` (removing glassmorphic blur distractions) and single-row responsive search/alerts/theme/motion controls.
3. **Auth Workspace Split (`AuthShell.tsx`):** Rebuilt `/login`, `/register`, and `/forgot-password` around a desktop `46% / 54%` split: Deep Navy informational panel (`max-w-[420px]`) paired with centered `max-w-[460px] rounded-[16px]` auth card and a dedicated compact mobile top header bar below `lg`.
4. **Full-Height Visualization Mode (`GraphWorkspace.tsx`):** Preserved full-bleed analytical canvas (`min-h-[640px]` + browser Fullscreen API) with collapsible filter/timeline controls.

## 2. Form & Grid Symmetry

- **Dashboard Tier Breakdown:** Updated from squeezed horizontal inline pills to responsive vertical-stack subcards (`grid-cols-1 xs:grid-cols-3 gap-2.5`), preventing numeric clipping on narrow panels and `320px` viewports.
- **ML Laboratory Experiment Launcher (`ml-lab/page.tsx`):** Refactored from uneven `12`-column cramming into a balanced 2x2 `sm:grid-cols-2 gap-3.5` grid with `h-10` aligned controls and a dedicated bottom-right `Queue Training Run` CTA row.
- **Table & Filter Toolbars (`transactions`, `alerts`, `accounts`, `investigations`):** Standardized every top filter strip to uniform `h-10` inputs/selects with `gap-2.5` rhythm.
