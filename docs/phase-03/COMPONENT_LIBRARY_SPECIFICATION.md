# FraudGraph AI — Reusable Component Library Specification

**Document ID:** `FG-P3-DOC-07`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  
**Primitives Base:** Radix UI + Tailwind CSS v4 + Lucide React + TanStack Table  

---

## 1. Foundational Component Inventory & Required States

Every foundational component implemented in `frontend/src/components/ui/` uses semantic CSS variables (Obsidian & Arctic compatible), visible `2px` focus rings (`:focus-visible`), and keyboard navigation.

| Component | Primitive / Implementation | Verified Interactive States | Accessibility Details |
|---|---|---|---|
| **Button & IconButton** | Native `<button>` with variants (`primary`, `secondary`, `ghost`, `danger`, `outline`) & sizes (`sm`, `md`, `lg`, `icon`) | `default`, `hover`, `focus-visible`, `active`, `disabled`, `loading` (inline spinner + `aria-busy`) | Requires `aria-label` on `IconButton`; `44px` touch sizing on mobile |
| **Input & SearchInput** | Controlled `<input>` wrapper with optional leading icon, clear button, label & helper/error slot | `default`, `hover`, `focus`, `disabled`, `error`, `success` | `aria-invalid`, `aria-describedby` linked to error text |
| **Select & DropdownMenu** | `@radix-ui/react-select`, `@radix-ui/react-dropdown-menu` | `default`, `hover`, `focus`, `open`, `disabled`, `error` | Full arrow-key navigation, `Escape` close, typeahead |
| **Checkbox, RadioGroup, Switch** | `@radix-ui/react-checkbox`, `react-radio-group`, `react-switch` | `unchecked`, `checked`, `hover`, `focus-visible`, `disabled` | Associated `<label>`, `aria-checked`, visible check/dot/thumb |
| **Tabs** | `@radix-ui/react-tabs` | `inactive`, `hover`, `active`, `focus-visible`, `disabled` | Arrow-key tab switching, `aria-selected` |
| **Tooltip & Popover** | `@radix-ui/react-tooltip`, custom accessible surface | `closed`, `hover/focus trigger`, `open` | Keyboard focus triggers tooltip; `Escape` dismisses |
| **Dialog & Drawer (Sheet)** | `@radix-ui/react-dialog` (centered modal + right/left slide-over drawer) | `closed`, `opening`, `open`, `loading action`, `closing` | Focus trap, `aria-labelledby`, `Escape` close, backdrop scrim |
| **Badge & StatusIndicator** | Semantic pill with icon + label (`Low`, `Medium`, `High`, `Critical`, `Healthy`, `Warning`, `Phase Planned`) | `default`, `interactive hover` | Always pairs text/icon with semantic tint—never color-only |
| **Card / Panel** | `SurfacePanel` (`Header`, `Title`, `Description`, `Content`, `Footer`) | `default`, `elevated`, `interactive hover`, `error` | Semantic `<section>` / headings |
| **Table Foundation & Pagination** | `@tanstack/react-table` wrapper + `Pagination` bar (`tabular-nums`) | `default`, `row hover`, `sorted`, `selected`, `loading skeleton`, `empty` | `aria-sort`, keyboard row focus, responsive scroll container |
| **Breadcrumbs** | `<nav aria-label="Breadcrumb">` `<ol>` | `link`, `hover`, `focus`, `current page` | `aria-current="page"` on terminal item |
| **Progress, Skeleton, Empty & Error States** | Determinate bar, pulse-free/reduced-motion-safe `Skeleton`, `EmptyState`, `ErrorState` | `loading`, `empty`, `error (with retry)`, `success` | `role="progressbar"`, `aria-valuenow`, `role="alert"` on error |
| **Toast Notifications** | Accessible notification stack (`useToast` context) | `info`, `success`, `warning`, `error`, `dismiss` | `aria-live="polite"` (or `assertive` on critical failure), keyboard dismiss |
