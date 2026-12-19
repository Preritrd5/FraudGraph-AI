# FraudGraph AI — Project Risk Register

**Document ID:** `FG-DOC-10`  
**Phase:** Phase 1/10 — Requirement Analysis, Feasibility & Scope Finalization  

---

## 1. Risk Assessment Matrix

Likelihood and Impact are rated on a 3-tier scale (`Low`, `Medium`, `High`). Unknown project parameters (exact competition deadline, team size, target budget/Supabase plan, dedicated hosting hardware) are tracked explicitly as unresolved constraints in Section 2.

| Risk ID | Risk Category | Description & Potential Failure Mode | Likelihood | Impact | Mitigation Strategy | Responsible Phase(s) |
|---|---|---|---|---|---|---|
| **RSK-01** | Excessive project scope | Large breadth across 9 modules, 7 primary pages, 2D/3D WebGL, XAI, and full ML Lab could dilute depth or cause incomplete edges. | High | High | Enforce P0/P1/P2 phased implementation checkpoints inside Phases 4–8; lock Phase 1 scope; prevent scope creep without formal approval. | Phase 1, 3, 6, 7, 8 |
| **RSK-02** | One-Class SVM computational limits | LIBSVM `OneClassSVM` scales $\mathcal{O}(n^2)\text{–}\mathcal{O}(n^3)$; fitting directly on millions of normal rows hangs or OOMs. | High | High | Benchmark sample budgets ($10\text{k}\text{–}100\text{k}$ normal rows) in Phase 2/5, tune `cache_size`, use deterministic stratified normal sampling, and document `Nystroem + SGDOneClassSVM` scalability comparison if needed. | Phase 2, 5 |
| **RSK-03** | Large dataset processing | Full `HI-Small_Trans.csv` (~5.08M rows, ~1.2–1.5 GB CSV) can exhaust RAM in naive Pandas/NetworkX loops or exceed Supabase limits. | High | High | Process offline ML features using columnar Parquet partitions, float32/categorical dtypes, vectorized Pandas/DuckDB aggregations, and bounded operational DB windows. | Phase 2, 4, 5 |
| **RSK-04** | Graph rendering performance | Rendering thousands of nodes/edges in Three.js or Cytoscape drops below 30 FPS or freezes browser tabs. | Medium | High | Enforce server-side `max_nodes` / `max_edges` caps ($\le 500$ default, $1{,}500$ max), progressive hop expansion, WebGL resource disposal, and particle throttling. | Phase 7, 9 |
| **RSK-05** | Insufficient dataset attributes | IBM AML-Data lacks device ID, IP, auth logs, and explicit FX rates, limiting true ATO detection and multi-currency exactness. | High | Medium | Explicitly frame as AML/illicit flow detection; implement ATO as *Behavioural Shift Indicators (Proxy)* with mandatory disclosures (`FR-A09`); define explicit FX normalization in Phase 2. | Phase 1, 2, 5, 8 |
| **RSK-06** | Temporal & target data leakage | Random splitting or global-window behavioral/graph features leak future behaviour or laundering labels into training, inflating test PR-AUC artificially. | Medium | High | Enforce strict `Timestamp` chronological splits (`MLR-01`), strictly causal `< t` feature computation (`MLR-04`), training-only scalers (`MLR-05`), and automated Pytest leakage assertions. | Phase 5, 9 |
| **RSK-07** | Weak model performance | Unsupervised `OneClassSVM` may struggle on noisy/subtle laundering patterns or yield lower PR-AUC than tree-based Isolation Forest. | Medium | Medium | Tune `nu`/`gamma` rigorously on validation data, engineer high-signal causal behavioural & graph features, and report comparative outcomes honestly without fabrication (`FR-G20`). | Phase 5, 9 |
| **RSK-08** | Excessive false-positive rates | At ~0.1% illicit prevalence, even 1–2% FPR floods investigators with unusable alert volumes. | High | High | Optimize threshold $\tau^*$ on Validation Precision@K / F1, provide False-Positive Slice Analysis (`FR-G14`), and add human disposition feedback tracking. | Phase 5, 6, 8 |
| **RSK-09** | Supabase resource limitations | Free Tier caps DB at 500 MB, single upload at 50 MB, storage at 1 GB, and pauses after 7 days idle. | High | High | Store bounded operational window in PostgreSQL, keep multi-million-row ML intermediates in backend Parquet, batch/throttle Realtime events, and confirm Supabase tier before Phase 4/10. | Phase 2, 4, 10 |
| **RSK-10** | Authentication & authorization failures | Misconfigured RLS, exposed `SUPABASE_SECRET_KEY`, or missing FastAPI JWT checks could leak investigation records. | Medium | High | Enable RLS on 100% of tables, validate JWTs server-side in FastAPI, run automated cross-user RLS negative tests in Phase 4 & 9, keep secrets strictly server-side. | Phase 4, 9 |
| **RSK-11** | Frontend & backend integration failures | Schema drift, CORS errors, or long-running ML HTTP timeouts between Next.js and FastAPI. | Medium | Medium | Generate/share strict Pydantic $\leftrightarrow$ TypeScript API contracts in Phase 2/3, use async background jobs for ML training & SHAP, and run Playwright E2E integration tests. | Phase 2, 4, 6, 9 |
| **RSK-12** | Dependency incompatibility | Python 3.13 wheel mismatches, `react-force-graph-3d` vs. standalone `three` prototype errors, or Next.js App Router SSR crashes. | Medium | Medium | Use standard CPython 3.13 (not `3.13t`), isolate WebGL/Plotly behind `'use client'` + `dynamic(..., { ssr: false })`, avoid duplicate `three` installs, pin exact lockfiles in Phase 3. | Phase 3, 7 |
| **RSK-13** | Mobile visualization limitations | Mobile GPUs or restricted browsers lack WebGL2 or throttle 3D physics loops. | Medium | Medium | Implement runtime WebGL capability detection + automatic seamless fallback to 2D `Cytoscape.js` (`FR-C19`) and responsive touch drawer controls. | Phase 7, 9 |
| **RSK-14** | Security vulnerabilities | Stored XSS in investigator notes, unsafe `.joblib`/pickle deserialization, or arbitrary CSV upload DoS. | Medium | High | Sanitize rendered markdown/CSV exports, verify SHA-256 on server-owned `.joblib` paths only (`SEC-09`), enforce strict upload schema/size caps & rate limits. | Phase 4, 5, 8, 9 |
| **RSK-15** | Deployment limitations | Serverless platforms (e.g., Vercel Functions) cannot host stateful/long-running Python ML/NetworkX workloads or large `.joblib` memory footprints. | High | High | Architect split deployment: Next.js frontend on web host + persistent containerized FastAPI/ML worker (RAM/CPU sized in Phase 2/10) + managed Supabase. | Phase 2, 10 |
| **RSK-16** | Competition demonstration failures | Live network outage, cold-paused Free-Tier Supabase DB, or slow on-demand SHAP stall during judge presentation. | Medium | High | Pre-warm database & active model before demo, pre-cache SHAP explanations for flagship demo transactions, and keep reproducible replay script ready (`FR-I01`..`FR-I09`). | Phase 10 |

---

## 2. Unresolved Constraints & Unknown Information

The following project parameters were not specified in Phase 1 inputs and are recorded explicitly without fabrication:
1. **Competition Deadline / Milestone Dates:** Unknown; affects buffer sizing between Phases 4–10.
2. **Team Size & Roles:** Unknown (solo developer vs. multi-person team); affects parallelizability of Phase 5/6/7.
3. **Target Development & Hosting Hardware:** Local dev RAM/CPU/GPU and production FastAPI container RAM/CPU budget unknown; critical for `OneClassSVM` sample cap and NetworkX in-memory graph budget.
4. **Supabase Plan Tier & Deployment Budget:** Currently `.env` references an existing Supabase project (`SUPABASE_PROJECT_ID`), but whether it is Free Tier (500 MB DB, 7-day pause) or Pro Tier (8 GB DB) is unverified until Phase 2/4 inspection.
5. **Authentication Access Model:** Whether competition evaluators/judges will use a pre-provisioned demo account, open sign-up, or read-only/authenticated single-tenant demo workspace needs confirmation before Phase 4 RLS design.

---

## 3. Phase 2 Verified Risk Findings

1. **RSK-03 / RSK-06 Update (CSV Structural Hazards Verified):** Controlled sample inspection confirmed duplicate column header `Account` (columns 2 & 4) and `48.28%` non-monotonic timestamps (`24,141/49,999`), plus `73.83%` `Reinvestment` self-loops (`36,916/49,999`) and only 2 illicit rows in the first 29 minutes (`HI-Small_Patterns.txt` chains span multiple days). Positional parsing, global chronological sorting, self-loop graph exclusion, and multi-day evaluation windows are now mandatory architectural controls.
2. **RSK-12 Update (Dependency Peer Alignment Verified):** `react-plotly.js` and `react-force-graph-3d` compatibility with Next.js 15/16 + React 19 requires `'use client'` + `next/dynamic(..., { ssr: false })` and potential React 19 peer overrides on `react-plotly.js`; `pandas` / `numpy` upper bounds must align with `shap` + `scikit-learn` on CPython `3.13.6` during Phase 3 lockfile pinning.
3. **RSK-09 Update (Verified Exact File Size vs. Free Tier):** `HI-Small_Trans.csv` is verified at `475,664,283 bytes` (`~453.6 MiB`), exceeding Supabase Free Tier's `50 MB` single upload cap and `500 MB` DB cap once indexed—validating the Phase 2 operational DB slice (`~178 MB` est.) + local Parquet ML pipeline split.

---

## 4. Phase 3 Verified Risk Findings

1. **RSK-14 Update (`pip-audit` Finding on `starlette==0.46.2`):** `fastapi==0.115.14` depends on `starlette<0.47.0` (`0.46.2`), which carries 14 `PYSEC-2026-*` advisories fixed in `0.47.2+`/`1.0.1+`. Evaluate non-destructive upgrade to a patched FastAPI minor release in Phase 4 (`DEPENDENCY_VERSION_REPORT.md`).
2. **RSK-09 / RSK-11 Update (Direct DB IPv6 `gaierror`):** Live `asyncpg` probe to `DATABASE_URL` raised `socket.gaierror` on an IPv4-only local route; Phase 4 must verify Supavisor IPv4 pooler connectivity or Supabase REST/PostgREST fallback prior to executing migrations.
3. **RSK-04 / NFR-10 Update (Lighthouse TBT):** Initial Lighthouse Performance score on `/` was `73` (`TBT 1817 ms`, `LCP 770.3 ms`, `CLS 0.0`, `Accessibility 100`). Optimize client hydration weight during Phase 6/9 to meet `90+` Performance target.

---

## 5. Phase 4 Verified Risk & Resolution Updates

1. **RSK-09 / RSK-11 Resolution (Supavisor IPv4 Pooler Fallback):** Confirmed `db.wraplivqioyxmxguwxxu.supabase.co` resolves only IPv6 (`AAAA`). Implemented automatic fallback in `PostgresPoolManager` to official Supavisor IPv4 pooler (`aws-0-ap-southeast-2.pooler.supabase.com:5432`, `statement_cache_size=0`), verified via live `19`-table migration and `health/ready` (`1672.0 ms`).
2. **RSK-10 Mitigation Verified (JWT Clock Skew & RLS Isolation):** Observed `ImmatureSignatureError` on live ES256 tokens due to minor local-vs-Supabase clock skew; resolved cleanly with `leeway=10`. Verified cross-user RLS and Storage isolation (`User A` vs `User B` vs `anon`) with automated cleanup.
3. **RSK-12 Note (Next.js 16 `middleware` Deprecation Warning):** `frontend/src/middleware.ts` builds and functions cleanly in Next.js `16.5.1`, emitting a deprecation notice favoring `proxy.ts`; schedule clean rename in Phase 6 if desired.
4. **Open Item Carried Forward (`RSK-14`):** `starlette==0.46.2` `pip-audit` advisories (`fastapi==0.115.14`) remain pending explicit approval for a targeted FastAPI minor upgrade prior to production deployment.

---

## 6. Phase 5, Phase 6 & Phase 7 Verified Risk & Constraint Updates

1. **RSK-09 Mitigation Verified (Supabase `266.16 MiB` Footprint):** Dual offline Parquet (`487.2 MB`, `5.078M` rows) + Postgres `COPY` operational slice (`100,000` held-out rows + `100,000` predictions + `10,454` alerts) kept total cloud DB footprint at `266.16 MiB` under the `500 MiB` Free Tier cap.
2. **RSK-04 / ML Scalability Verified (`25k` Sample Cap + SHAP Latency):** Empirical scalability (`5k..49,999`) showed identical Validation AP (`0.00201`) at `25k` vs `49,999` (`3.785s` vs `16.538s`); `KernelExplainer` cost (`850.54 ms/tx` on `EXP-C`) confirmed async on-demand execution for Phase 8.
3. **RSK-05 / Imbalance & Typology Caveat:** Unsupervised single-edge `EXP-C` OCSVM caught `28.38%` of `UNASSIGNED` (`7.29%` overall Test recall at `9.63%` FPR), leaving multi-hop typologies (`CYCLE`, `GATHER-SCATTER`) as open motivation for Phase 7 interactive graph clustering & Phase 8 investigation triage.
4. **Deferred Testing Debt Logged Cleanly:** Per user direction (*"No testing now, first complete all phases later will see about testing"*), `test_replay_and_apis.py`, Playwright E2E/responsive/WebGL suites, and Lighthouse performance runs remain **pending execution** prior to final Phase 10 competition sign-off.
5. **RSK-12 Middleware Notice:** Next.js `16.5.1` build emits a benign deprecation warning recommending migration from `middleware.ts` to `proxy.ts`; compile, lint, and `17/17` static/dynamic routes succeed with exit code `0`.

---

## 7. Phase 8 Verified Risk & Governance Updates

1. **RSK-07 Mitigation (Authentic Multi-Layer XAI vs Probability Confusion):** Enforced explicit `calibrated_probability = null` on One-Class models, preserved original persisted `model_id` per explanation (`prediction_explanations`), handled cold-start & zero-variance features cleanly, and kept synchronous alerts sub-`15ms` by gating `KernelExplainer` behind explicit on-demand or `background_jobs` execution.
2. **RSK-10 / Storage Integrity Verified in Design:** Enforced `owner_id` filtering across all case/link/evidence/note/timeline/report routes, immutable `case_history_events` / `case_note_revisions`, MIME/size checks on uploads, and automatic Storage rollback on DB write failure; installed `reportlab==5.1.3` and `pypdf==7.4.0` cleanly without external OS binary blockers.
3. **Deferred Phase 8 Live E2E & Cross-User Security Verification:** Per user instruction to defer full testing until after all phases are implemented, live HTTP cross-user isolation tests, Playwright investigation flows, and generated PDF screenshot checks remain pending execution in the final testing phase.

---

## 8. Phase 9 Verified Risk Resolutions & Residual Constraints

1. **`RSK-14` (`starlette==0.46.2` CVEs) RESOLVED (`BUG-P9-00`):** Upgraded `fastapi==0.168.1` + `starlette==1.10.0` (`pip-audit --local`: `No known vulnerabilities found`; `npm audit`: `0` total).
2. **`RSK-06` & `RSK-07` Audited Empirically:** Verified `5,078,345`-row Parquet ordering + disjoint `150k` untouched early-Test holdout (`EXP-C` ROC-AUC `0.72037`, Top-1000 P `0.003`; Val-to-Test calibration drift logged candidly).
3. **`RSK-04` & `RSK-11` Resolved & Benchmarked:** Reduced NetworkX cold build `75s -> 5.6s`, analytics P50 `617.55ms -> 2.52ms`, verified Chromium SwiftShader `30.8 fps` 3D / `60.2 fps` 2D at `300` nodes with `0.00 MB` heap growth across 3x mode transitions; resolved `11` runtime/visual defects (`BUG-P9-01..11`).
4. **Residual Constraints Carried into Phase 10 (`RSK-09 / RSK-15 / Perf`):** WAN RTT to `ap-southeast-2` adds `~1.3–2.1s` to uncached SQL list endpoints when run outside Sydney; authenticated Desktop Lighthouse Performance (`15–29`) is driven by `plotly.js-dist-min` client hydration (`TBT 2.7–3.8s`) & panel CLS (`0.25–0.42`); Firefox/WebKit Playwright caches and physical GPU hardware were unavailable in local testing.

---

## 9. Phase 10 Final Risk Closure & Deployment Governance (`RSK-15 / RSK-16`)

1. **`RSK-11 / RSK-10` Hardening Verified:** Fixed middleware ordering (`CORSMiddleware` wrapping inner HTTP middleware), added `max_inactive_connection_lifetime=45.0` & single-flight analytics cache locking, fixed FK safety on auto-provisioned `user_preferences`, and eliminated nested `<Link><Button>` overlap & `_rsc` console `404`s.
2. **`RSK-16` Mitigation Complete:** Produced verified interactive WebM recording (`41.3 MB`), 14-slide 16:9 PPTX/PDF deck, 8-page PDF/DOCX report, contingency playbook, and 52-question Q&A bank.
3. **`RSK-15` Governance Status:** Live production deployment (Vercel Pro `$20/mo` + Render Standard/Pro `$25–$85/mo` in `ap-southeast-2` + Supabase Pro `$25/mo`) is fully costed, architected, and **POSTPONED** until separate stakeholder authorization.
