# FraudGraph AI — Phase 6 API Integration Report

**Phase:** 6/10 — Premium Frontend & Page-by-Page Development  
**Primary Modules:** `frontend/src/lib/api/platform.ts` (`201L`), `frontend/src/lib/api/client.ts` (`128L`), `frontend/src/types/platform.ts` (`280L`)

---

## 1. Typed TanStack Query Service Layer

All frontend data fetches run through typed async clients in `platform.ts` and `client.ts` attaching the active Supabase Auth access token automatically as `Authorization: Bearer <jwt>`:

- **Analytics:** `getAnalyticsSummary()`, `getAnalyticsTrends()`, `getRiskDistribution()`, `getClusterAnalytics()`.
- **Transactions & Live Inference:** `listTransactions()`, `getTransactionDetail()`, `scoreSingleTransaction()`.
- **Replay Control:** `listReplaySessions()`, `createReplaySession()`, `startReplay()`, `pauseReplay()`, `resumeReplay()`, `stopReplay()`, `resetReplay()`, `updateReplaySpeed()`.
- **Accounts & Graph:** `listAccounts()`, `getAccountProfile()`, `getAccountTransactions()`, `getAccountNeighbors()`, `exploreGraph()`, `getGraphClusters()`, `traceGraphPaths()`, `refreshGraphSnapshots()`.
- **Alerts & Cases:** `listAlerts()`, `reviewAlert()`, `listCases()`, `getCaseDetail()`.
- **ML Laboratory:** `compareExperiments()`, `launchExperiment()`, `activateModel()`, `getDatasetQuality()`.

---

## 2. Query Invalidation & Error Resilience

- Mutations (`reviewAlert`, `activateModel`, `startReplay`/`pauseReplay`, `launchExperiment`) invalidate scoped TanStack Query keys (`["alerts"]`, `["ml"]`, `["replay"]`, `["analytics"]`) and surface semantic feedback via `useToast()`.
- Query failures render explicit accessible `ErrorState` banners with one-click retry actions rather than silent blank panels or hardcoded mock fallbacks.
