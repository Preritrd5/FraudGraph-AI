# FraudGraph AI — Duplicate Control & Interactive Nesting Removal Log

**Document ID:** `FG-DESIGN-08`

---

## 1. Duplicate Controls Eliminated

| Item | Page / Module | Duplicate Before Fix | Clean Consolidation |
|---|---|---|---|
| **`DUP-01`** | `/investigations` | Case Header rendered `"Export PDF Report"` while the Reports tab rendered `"Generate PDF"`, calling identical `generateReportMutation.mutate("pdf")`; header also carried an extra `"Reports (N)"` button duplicating the tab bar directly below. | Removed both redundant header buttons; case dossier exports reside cleanly in the `Reports` tab toolbar (`Generate PDF`, `Markdown`, `JSON`). |
| **`DUP-02`** | `/transactions` | Client `DataTableFoundation` rendered `Previous / Next` directly above the authoritative server pagination bar (`< Prev / Next >`). | Added `hidePagination` to [DataTableFoundation.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/ui/DataTableFoundation.tsx) and enabled it in [transactions/page.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/transactions/page.tsx) so only the true server-side pagination bar renders. |

## 2. Nested Interactive DOM Repairs (`<Link><Button>` Elimination)

Replacing nested `<Link href=...><Button>` elements with single `<Link className={buttonVariants(...)}>` elements resolved HTML5 invalid interactive nesting AND eliminated `768px` bounding-box overlap detections across:

- [CommandCenterShell.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/layout/CommandCenterShell.tsx) (desktop header Sign In & sidebar Sign In)
- [page.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/page.tsx) (`Open Graph Workspace`, `View Queue`, sign-in prompt CTAs)
- [transactions/page.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/transactions/page.tsx) (`Inspect Sender Account`, `Open in Graph Workspace`)
- [accounts/page.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/accounts/page.tsx) (`Explore in Graph`, `Graph ->`)
- [investigations/page.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/investigations/page.tsx) (`Investigate Network (2D/3D)`)
- [ExplainabilityWorkbench.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/xai/ExplainabilityWorkbench.tsx) (2D/3D graph deep-link)
- [not-found.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/not-found.tsx), [auth/unauthorized/page.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/auth/unauthorized/page.tsx), [forgot-password/page.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/forgot-password/page.tsx), [register/page.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/register/page.tsx)

## 3. Navigation & Label Harmonization

- Standardized all residual `"Command Foundation"` breadcrumb and empty-state references across [settings/page.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/settings/page.tsx), [not-found.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/not-found.tsx), and [AuthShell.tsx](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/components/layout/AuthShell.tsx) cleanly to `"Intelligence Dashboard"`.
- Added [icon.svg](file:///C:/Users/Ananya/FraudGraph-AI/frontend/src/app/icon.svg) and disabled unnecessary automatic Next.js sidebar `Link` RSC prefetch probes on unauthenticated redirects (`middleware.ts` + `window.location.assign("/login")` on Sign Out).
