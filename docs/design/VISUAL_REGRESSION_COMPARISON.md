# FraudGraph AI — Visual Regression Comparison (Before vs. After Master Refinement)

**Document ID:** `FG-DESIGN-12`  
**Before Capture Directory:** `docs/design/evidence/before/desktop/` (`11` baseline Midnight Navy & Cream screenshots)  
**After Capture Directory:** `docs/design/evidence/after/` (`16` desktop/tablet/mobile/responsive screenshots)

---

## 1. Visual Improvement Verification Matrix

| View | Observed Before Issue (`docs/design/evidence/before/`) | Observed After State (`docs/design/evidence/after/`) |
|---|---|---|
| **`/login`** (`00-login-midnight.png`) | Asymmetric auth container spacing and smaller button styling | Crisp `46% / 54%` Midnight Navy & Warm Cream split layout (`max-w-[460px] rounded-[16px]` card, `40px` inputs, readable legal/support box) |
| **`/` Midnight & Cream** (`01`, `01b`) | `Account Tier Breakdown` `sm:grid-cols-3` cramped numeric counts (`6,114` tight against badge); inner wrapper padding variance | Balanced `grid-cols-1 xs:grid-cols-3` stacked cards, unified `h-16` zero-blur header, crisp `Outfit` headings & `JetBrains Mono` tabular figures; Deep Navy `#0D1C42` sidebar stays cleanly anchored in Cream Light Mode |
| **`/transactions`** (`02`) | Duplicate client + server pagination bars stacked; `h-8` filter selects misaligned against inputs | Single authoritative server pagination footer (`hidePagination` on `DataTableFoundation`), uniform `h-10` filter strip (`w-60` search + `All Channels` + `All Risk Scores`) |
| **`/graph`** (`03`, `03b`) | Clipped search placeholder `"Focus account (ba..."` | Clean `"Focus bank:account..."` placeholder inside `w-60 h-9` toolbar control matching `3D WebGL` / `2D Forensic` / `Table View` height; crisp Cytoscape & Three.js cluster geometry |
| **`/investigations`** (`06`) | Duplicate `"Export PDF Report"` in header beside `"Generate PDF"` in Reports tab; `"Case # or title..."` clipped at `w-36` | Zero duplicate export buttons; clean `"Search cases..."` input + `h-10` lifecycle controls + `Reports (1)` clean PDF card |
| **`/ml-lab`** (`07`) | Uneven 12-column form row squeezing 4 inputs next to CTA | Symmetrical `2x2` `sm:grid-cols-2` form grid with `h-10` inputs/selects + dedicated bottom-right `Queue Training Run` button |
| **`/settings`** (`08`) | Residual `"Command Foundation"` breadcrumb and empty-state references | Harmonized `"Intelligence Dashboard"` breadcrumb and clean operational copy |
