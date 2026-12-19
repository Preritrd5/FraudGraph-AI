# FraudGraph AI — Judges' Question & Answer Bank (52 Questions Across 7 Categories)

*(Each entry pairs a concise 20-second spoken viva summary with deep engineering/mathematical precision.)*

---

## Category A — One-Class Classification & Scikit-learn One-Class SVM (Q1–Q9)

### Q1. Why use One-Class Classification instead of standard binary XGBoost or Logistic Regression?
- **Viva:** Binary classifiers require abundant, timely labels for every emerging fraud typology; One-Class SVM models legitimate transaction boundaries using normal examples only, flagging unseen anomalies without assuming future schemes resemble past frauds.
- **Deep Dive:** In `HI-Small`, illicit flows represent `0.1019%` (`5,177 / 5,078,345`) distributed across 9 distinct sub-graph topologies. `OneClassSVM` (`sklearn.svm.OneClassSVM`, RBF kernel) estimates a minimum-enclosing hypersphere/hyperplane support in RKHS governed by upper-bound support-vector/outlier fraction $\nu$.

### Q2. How do you distinguish Anomaly Score, Composite Risk Score, and Fraud Probability?
- **Viva:** They are never interchangeable: the anomaly score is the signed SVM hyperplane distance, the risk score is a bounded `0–100` operational triage index, and calibrated probability is explicitly `null` because uncalibrated OCSVM margins are not posterior probabilities.
- **Deep Dive:** `OneClassSVM.decision_function(x)` produces signed margins where negative/lower values lie outside normal support; FraudGraph AI rescales margin rank/distance into `[0, 100]` purely for alert prioritization (`Low/Medium/High/Critical`) while setting `calibrated_probability = null` across schema, API, and XAI drawer.

### Q3. Why cap One-Class SVM normal training samples at `25,000` out of `3.04M` training rows?
- **Viva:** Standard LIBSVM RBF `OneClassSVM` scales super-quadratically ($\mathcal{O}(n^2\text{--}n^3)$). Our empirical benchmark proved `N=25,000` matches `N=49,999` validation Average Precision (`0.00201`) while training `4.4x` faster (`3.79s` vs `16.54s` core fit, `20.45 MiB` vs `40.86 MiB` RAM).
- **Deep Dive:** See [scalability_benchmark.json](file:///C:/Users/Ananya/FraudGraph-AI/data/processed/scalability_benchmark.json): retained support vectors scale linearly with $\nu N$ (`758` at `25k`, `1,510` at `49,999`), directly governing live per-transaction latency.

### Q4. Why does `OneClassSVM` sometimes trail `IsolationForest` in overall ROC-AUC (`0.720` vs `0.795`) yet lead Top-1000 triage (`0.003` vs `0.001`)?
- **Viva:** RBF OCSVM forms smooth density-support boundaries in standardized space, ranking extreme outliers sharply at the top-1000 queue even where tree-ensemble splits partition sparse background space more uniformly. We report both honestly.
- **Deep Dive:** On the `150k` untouched holdout (`phase9_scientific_audit.json`), `EXP-C` achieves `0.003` Precision@1000 and `0.002` Precision@500 while Isolation Forest leads global ROC-AUC (`0.79453`) and throughput (`19,786` rows/s).

### Q5. Why did `EXP-C`'s validation-calibrated `1% / 5%` FPR threshold yield `0` alerts on the untouched early-Test holdout (`phase9_scientific_audit.json`)?
- **Viva:** Transaction cadence and network degree density grew chronologically between Validation (Sept 6–8) and Test (Sept 8–18), shifting raw RBF hyperplane margins upward — a real calibration-drift phenomenon we audited and documented rather than hiding.
- **Deep Dive:** This empirically proves why static single-cutoff thresholding without rank/top-K recalibration degrades across drifting windows (`FR-G20`), motivating continuous human triage and adaptive scoring.

### Q6. Why train exclusively on normal transactions (`Is Laundering == 0`)?
- **Viva:** Pure unsupervised novelty detection verifies `OneClassSVM` never relies on hindsight labels in `X_train`, ensuring true capability against novel transfer patterns.

### Q7. How did you choose `RobustScaler` instead of `StandardScaler`?
- **Viva:** Financial amounts span `$0.01` to `>$1.56B`; median/IQR `RobustScaler` prevents ultra-large wire outliers from compressing ordinary payment distances near zero.

### Q8. What happens if `gamma` or `nu` is poorly tuned?
- **Viva:** Excessive `nu` inflates false positives exponentially at `0.1%` prevalence; tiny `gamma` underfits multi-modal payment channels into a coarse hypersphere while overly large `gamma` overfits individual normal training points.

### Q9. How do you verify prediction reproducibility?
- **Viva:** Fixed RNG seeds (`random_state=42`), deterministic `(tx_timestamp, source_row_index)` sorting, SHA-256 verification on `.joblib` bundles (`ec819517...` through `LOF`), and seed-sensitivity audits (`seed=42` ROC-AUC `0.7041` vs `seed=99` `0.70651`).

---

## Category B — Dataset, Temporal & Feature Leakage Prevention (Q10–Q17)

### Q10. What critical data quality flaws did you uncover in IBM AML `HI-Small_Trans.csv`?
- **Viva:** Three major hazards: duplicate column header names (`Account` appeared twice), `2,418,736` non-monotonic timestamp transitions in raw file order (`47.6%`), and `591,212` `Reinvestment` self-loops (`11.6%` full file, `73.8%` in early hours).
- **Deep Dive:** Without positional header renaming and sorting by `(tx_timestamp, source_row_index)`, chronological splitting fails and future laundering flows leak into earlier slices (`hi_small_manifest.json`).

### Q11. How do you prevent cross-bank account collisions?
- **Viva:** Raw account numbers collide across the `30,528` simulated institutions, so every account is canonicalized globally as `BankCode:AccountNumber` (e.g., `070:100428660`).

### Q12. How do you handle 15 different currencies fairly?
- **Viva:** Rather than comparing Yen directly with Dollars or Bitcoin (`146,066` rows), we estimate median implied FX conversion ratios strictly inside `Train` cross-currency rows and normalize every amount into USD (`amount_paid_usd`) plus `log1p`.

### Q13. How do Tier 1, Tier 2, and Tier 3 features prove incremental value cleanly?
- **Viva:** Holding sample budget (`N=25,000`), hyperparameters, and holdout sets identical, Tier 2 causal behaviour lifts untouched ROC-AUC from `0.569` to `0.693`, and Tier 3 NetworkX topology lifts it further to `0.720` (`+0.15266`, `95% CI [+0.10206, +0.20072]`).

### Q14. How do you guarantee Tier 2 & Tier 3 features don't leak future information?
- **Viva:** Every rolling behavioral count/volume and NetworkX in-degree/out-degree/reciprocity/community stat at transaction $i$ reads strictly preceding timestamps $< t_i$, verified by automated pytest leakage regression tests.

### Q15. Does money laundering in IBM AML equal all forms of financial fraud (e.g. phishing/ATO)?
- **Viva:** No — IBM AML models synthetic placement/layering/integration laundering. Our UI and docs explicitly disclose that "Account Takeover" indicators are purely behavioural-shift proxies because device ID, IP, and auth telemetry do not exist in the dataset.

### Q16. Why `60% / 20% / 20%` chronological split instead of K-fold cross-validation?
- **Viva:** K-fold shuffles future laundering networks into past folds, creating unrealistically optimistic scores in time-dependent banking streams; chronological Train -> Validation -> Test mirrors live deployment.

### Q17. Can synthetic IBM AML generalization be assumed on real production bank data?
- **Viva:** Never automatically — synthetic generators under-represent real noisy merchant behaviors and external identity signals, so model recalibration and pilot shadowing are required before real production deployment.

---

## Category C — Graph Intelligence & NetworkX Engine (Q18–Q25)

### Q18. What role does NetworkX play beyond drawing node-link pictures?
- **Viva:** NetworkX builds directed multi-edge graphs excluding self-loops, computes weighted Louvain communities (`27,935` detected across `77,839` operational nodes), PageRank, bilateral reciprocity, and extracts causal graph features that raise OCSVM ROC-AUC by `+0.153`.

### Q19. Why exclude `Reinvestment` self-loops (`591,212` edges) from graph topology while retaining them in features?
- **Viva:** Self-loops add artificial degree without representing fund movement between distinct entities. Storing them as node attributes preserves risk signal while keeping inter-account path traversal clean.

### Q20. How do you prevent graph queries from timing out or starving FastAPI?
- **Viva:** During Phase 9 we moved synchronous `nx.pagerank` + Louvain compilation into `await asyncio.to_thread(...)`, eliminated `LEFT JOIN LATERAL` cold SQL bottlenecks (`75s -> 5.6s`), pre-warmed cache at startup, and bounded API queries (`max_nodes <= 300`).

### Q21. How do 3D WebGL (`Three.js`) and 2D (`Cytoscape.js`) stay 100% consistent?
- **Viva:** Both renderers consume the exact same Pydantic/TypeScript canonical Graph DTO inside shared React state (`GraphWorkspace`), preserving node selection, filters, timeline cutoffs, and cluster isolation seamlessly across switches.

### Q22. How is multi-hop fund movement computed causally?
- **Viva:** Temporal path tracing only traverses directed edges `(u -> v)` where intermediate timestamps are non-decreasing and within configured time cutoffs — scrubbing historical timelines strips future edges deterministically.

### Q23. What happens on low-end laptops or browsers without WebGL2?
- **Viva:** `useSyncExternalStore` probes WebGL capability cleanly at runtime and automatically falls back to **2D Cytoscape** (`60.2 FPS`) and an accessible **Tabular Relationship View** (`zero JS heap bloat` across transitions).

### Q24. What real FPS & memory telemetry did you observe in Graph Intelligence?
- **Viva:** Under headless SwiftShader software rendering at 300 nodes / 275 edges, Three.js WebGL ran at `30.8 FPS` (`33.4 ms` p95 frame) and Cytoscape 2D at `60.2 FPS` (`16.7 ms` p95) with `0.00 MB` heap growth (`77.63 MB` steady).

### Q25. Are graph cycles or dense clusters treated as proof of fraud?
- **Viva:** Never — treasury sweeps and legitimate clearing hubs also form dense hubs, so clusters are presented purely as investigative leads.

---

## Category D — Explainable AI (XAI) & Human Verification (Q26–Q32)

### Q26. Why build a 3-layer XAI architecture instead of one SHAP bar chart?
- **Viva:** Statistical deviation (how weird a transaction looks vs history), model-specific sensitivity (what actually shifts the OCSVM margin), and graph context (who sent funds to whom) answer three distinct investigative questions that single attribution conflates.

### Q27. Did you use Gemini API to generate FraudGraph AI's ML explanations?
- **Viva:** Explicitly NO (`FR-D11`) — Scikit-learn statistical deviation, direct OneClassSVM counterfactual perturbation, and `shap.KernelExplainer` produce all attribution numerics strictly mathematically. Gemini is optional/strictly isolated if used for case text summarization.

### Q28. What did your KernelSHAP feasibility experiment prove?
- **Viva:** Summarizing 3M normal rows with `kmeans(K=25)` lets `shap.KernelExplainer` run in `110 ms/tx` (Tier 1) and `850.54 ms/tx` (Tier 3 Graph) — fast enough for on-demand single-alert investigation, too expensive for inline 100k batch scoring, so synchronous alerts stay sub-15ms via sensitivity perturbation.

### Q29. What happens when a transaction sits close to the SVM hyperplane (`|f(x)| < epsilon`)?
- **Viva:** Predictions within `boundary_epsilon` are automatically flagged `Uncertain / Review Recommended`, prioritizing human-in-the-loop analyst disposition rather than automated rejection.

### Q30. Are explanations pinned to the exact model version that scored the alert?
- **Viva:** Yes — `prediction_explanations` stores `model_id`, ensuring promoting a new active model in ML Lab never retroactively corrupts historical audit explanations.

### Q31. Why is counterfactual sensitivity perturbation exact for `OneClassSVM`?
- **Viva:** Replacing feature $j$ with the training normal median directly queries `model.decision_function()`, yielding exact ground-truth RBF hypersurface sensitivity $\Delta f_j$ without linear surrogate noise.

### Q32. How do human verification verdicts help operations?
- **Viva:** Verdicts (`Confirmed Fraud/Laundering`, `False Positive`, `Needs Investigation`) persist in `human_reviews`, update alert lifecycle status, and link directly into investigation case dossiers and false-positive slice monitoring.

---

## Category E — Supabase Persistence, Security & System Architecture (Q33–Q41)

### Q33. Why split between FastAPI + Python backend and Next.js + Supabase instead of running Python directly in Vercel Functions?
- **Viva:** Serverless functions impose tiny timeouts and memory limits incompatible with NetworkX multi-graph caching, RBF SVM inference bundles, `KernelSHAP`, and long-running chronological replay workers.

### Q34. How many Supabase PostgreSQL tables exist and how is multi-user isolation guaranteed?
- **Viva:** `25` PostgreSQL tables with **Row Level Security enabled on 100% of tables**, verified by automated Pytest cross-user checks ensuring User B gets `404/403` when reading User A's cases, evidence, or Storage files.

### Q35. Where are sensitive Supabase and PostgreSQL keys stored?
- **Viva:** Strictly server-side in FastAPI `.env` / host secrets; browser bundles receive only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, zero service-role secrets appear in client code, logs, or API responses.

### Q36. How did you overcome IPv6-only Supabase DB DNS errors on Windows IPv4 hosts?
- **Viva:** `PostgresPoolManager` detects missing IPv4 `AF_INET` routes on `db.<ref>.supabase.co` and automatically falls back cleanly to official Supavisor IPv4 pooler (`aws-0-ap-southeast-2.pooler.supabase.com:5432`, `statement_cache_size=0`), verified at `1.3s` readiness.

### Q37. How is Supabase Storage secured for private PDF reports and uploaded evidence?
- **Viva:** All four buckets (`datasets`, `models`, `evidence`, `reports`) are private with no public URL access; downloads issue short-lived signed URLs after verifying case ownership and SHA-256 checksums.

### Q38. What happens if database writes fail during file upload?
- **Viva:** Atomic compensating rollback deletes orphaned objects from Supabase Storage so cloud storage never drifts out of sync with SQL records.

### Q39. How does real-time alerting avoid hitting Free-Tier Realtime limits (`2M messages/mo`)?
- **Viva:** `supabase_realtime` publishes selectively on 10 operational tables (`alerts`, `replay_sessions`, `background_jobs`, cases, evidence/notes) with bounded event emission rather than broadcasting 100k bulk transaction writes.

### Q40. What dependency vulnerability audit did you perform?
- **Viva:** During Phase 9, `pip-audit --local` flagged 14 advisories in legacy `starlette==0.46.2`; upgrading to `fastapi==0.168.1` and `starlette==1.10.0` yielded **`0` vulnerabilities** in both `pip-audit` and `npm audit`.

### Q41. What protects investigator notes and reports from XSS or path traversal?
- **Viva:** Server-enforced UUID validation, plain-text/React-escaped markdown rendering, ReportLab server-side PDF synthesis without Chromium HTML execution risk, and strict filename/MIME/size checks on multipart uploads.

---

## Category F — Frontend Design, UX Refinement & Accessibility (Q42–Q47)

### Q42. Why choose the Midnight Navy & Cream palette (`#010736`, `#0D1C42`, `#22396F`, `#FCF1D0`)?
- **Viva:** Financial intelligence demands sober executive restraint rather than distracting neon templates; Midnight Navy anchors high-density dark analytics cleanly (`15.86:1`–`18.88:1` contrast) while anchoring the Cream Light Mode sidebar identically.

### Q43. What concrete structural defects did the Master UI/UX Refinement eliminate?
- **Viva:** It removed nested `<Link><Button>` DOM elements (fixing invalid HTML and tablet interactive overlaps), eliminated duplicate PDF/Reports triggers (`investigations`) and duplicate pagination footers (`transactions`), standardized `40px` control heights and `Outfit`/`Inter`/`JetBrains Mono` typography, and verified `0` horizontal overflow from `320px` to `1920px`.

### Q44. Why did authenticated Lighthouse Desktop Performance score `15–29` while `/login` scored `85–96`?
- **Viva:** We report honestly that `plotly.js-dist-min` (~3 MB visualization bundle) + dynamic multi-chart panel shifts generate ~2.7–3.8s TBT on initial hydration on analytical pages, whereas public routes score `85` Desktop / `96` Mobile Performance and `90–100` Accessibility across all tested views.

### Q45. How did you verify keyboard and mobile accessibility?
- **Viva:** Skip-to-content links, semantic ARIA landmarks (`aside`, `nav`, `main`), `:focus-visible` `2px` outlines, `44px` minimum mobile touch buttons, Escape dismissal on Radix modals/drawers, and pinch-zoom enabled viewport tags.

---

## Category G — Competition Engineering, Future Production & Limits (Q46–Q52)

### Q46. Why keep full operational DB ingestion at `100,000` rows instead of all `5,078,345` rows?
- **Viva:** Ingesting the contiguous `100,000`-row held-out Test slice (`77,839` accounts, `10,454` alerts) keeps Supabase PostgreSQL at **`266.16 MiB`** safely within the `500 MiB` Free Tier limit while ML training/evaluation pipelines still process the full `5.078M`-row Parquet matrix reproducibly.

### Q47. Why postpone live cloud deployment during Phase 10?
- **Viva:** Per explicit project governance, production deployment is postponed to avoid unnecessary cloud spend and premature exposure until separately authorized; comprehensive staging/production manifests, cost research (`Vercel Pro + Render Standard + Supabase Pro`), and rollback checklists are ready under `competition/deployment/`.

### Q48. What causes `1.3–2.1s` uncached list endpoint latency locally, and how does production hosting solve it?
- **Viva:** Our Windows dev machine queries Supabase `ap-southeast-2` (Sydney) across consumer internet RTT (`~200ms/round-trip`); colocating FastAPI on Render `ap-southeast-2` (`$25–$85/mo`) cuts PostgreSQL RTT to `<10ms`, while server-side TTL analytics caching already delivers **`2.52 ms` P50** on warmed dashboard endpoints.

### Q49. Can an analyst train a custom experiment directly from the UI?
- **Viva:** Yes — ML Laboratory queues bounded background runs (`cap <= 50,000` normal samples) for One-Class SVM, Isolation Forest, or LOF across Tier 1–3 features, streams job updates via Supabase Realtime, and supports 1-click active model promotion.

### Q50. What happens if `GET /analytics/summary` gets hit concurrently while cache is cold?
- **Viva:** Per-key `asyncio.Lock` single-flight deduplication ensures only one PostgreSQL query executes while waiting callers share the result across a pre-warmed 30-minute TTL window.

### Q51. How would FraudGraph AI ingest live production bank feeds (Kafka / ISO-20022)?
- **Viva:** FastAPI scoring endpoints already accept typed JSON transaction events cleanly without code redesign; a Kafka consumer service would write normalized rows into PostgreSQL partitions and invoke the same loaded `.joblib` + incremental causal graph cache.

### Q52. What is your single biggest empirical takeaway for the judges?
- **Viva:** Honest scientific methodology beats inflated claims: adding strictly causal NetworkX graph topology delivers a statistically significant **`+0.153` ROC-AUC** gain for One-Class SVM over transaction-only baselines, and pairing it with transparent 3-layer XAI and interactive 2D/3D investigation makes human analysts dramatically faster without ever mistaking an anomaly for proof of guilt.
