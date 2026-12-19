# FraudGraph AI — Animation & Micro-Interaction System

**Document ID:** `FG-P3-DOC-09`  
**Phase:** Phase 3/10 — Premium UI/UX Blueprint & Project Initialization  
**Engine:** `motion` (`motion/react`) + CSS Transitions  

---

## 1. Animation Tokens

| Token Name | Duration | Easing (`cubic-bezier`) | Distance / Transform | Usage |
|---|---|---|---|---|
| `--motion-micro` | `120ms` | `[0.2, 0, 0, 1]` | `scale(0.98)` / opacity | Button press, checkbox/switch toggle, focus ring transitions |
| `--motion-standard` | `180ms` | `[0.16, 1, 0.3, 1]` | `4px–8px` translate / opacity | Sidebar collapse, dropdowns, tooltips, tab indicators |
| `--motion-page` | `220ms` | `[0.16, 1, 0.3, 1]` | `6px` vertical + opacity | Route/view transitions (non-blocking) |
| `--motion-panel` | `260ms` | `[0.16, 1, 0.3, 1]` | `24px` slide + opacity | Investigation drawers, filter rails, modal dialogs |
| `camera-focus` | `400ms–750ms` | Smooth ease-in-out | Distance-proportional | Three.js `cameraPosition()` fly-to transitions (Phase 7) |

---

## 2. Governance & Reduced-Motion Rules
1. **Zero Constant Decorative Motion:** No idle pulsing KPI cards, bobbing icons, or infinite shimmer loops when idle.
2. **GPU-Friendly Properties Only:** Animate strictly `transform` and `opacity` (never `width`/`height`/`top`/`left` layout thrashing where avoidable).
3. **Reduced-Motion Compliance (`UX-14`):** `<MotionConfig reducedMotion="user">` wraps the app shell, paired with `[data-reduced-motion="true"]` CSS overrides (`transition-duration: 0.01ms !important`) and instant camera jumps / disabled 3D edge particles when reduced motion is enabled.
