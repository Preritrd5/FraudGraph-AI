# FraudGraph AI — Future Production Deployment Plan *(Execution Postponed)*

**Document ID:** `FG-P10-02` | **Status:** Planning Complete — **Actual Cloud Deployment Explicitly Postponed**

---

## 1. Staged Future Cutover Sequence

1. **Stage 1 — Cloud Data Tier Promotion (`Supabase Pro`):** Upgrade target project `wraplivqioyxmxguwxxu` (or create isolated production project) to Pro (`$25/mo`) to disable 7-day auto-pause and expand DB quota from `500 MB` to `8 GB`.
2. **Stage 2 — Backend Compute Provisioning (`Render Standard/Pro` in `ap-southeast-2`):** Build Python 3.13 container using pinned [requirements.txt](file:///C:/Users/Ananya/FraudGraph-AI/backend/requirements.txt), start single coherent worker (`uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`), configure `>= 2 GB` RAM (`4 GB` recommended for multi-experiment retraining), and attach `/api/v1/health/ready` healthcheck.
3. **Stage 3 — Frontend Edge Provisioning (`Vercel Pro`):** Connect `frontend/` root directory (`npm run build`), bind `NEXT_PUBLIC_API_URL` to backend HTTPS domain, verify zero private secrets in Vercel build env.
4. **Stage 4 — Post-Cutover Verification & Rollback Readiness:** Run smoke verification (Auth flow, `/graph`, XAI drawer, PDF generation) and retain instant immutable build rollback aliases.

*Reference Operational Runbook:* [competition/deployment/FUTURE_DEPLOYMENT_GUIDE.md](file:///C:/Users/Ananya/FraudGraph-AI/competition/deployment/FUTURE_DEPLOYMENT_GUIDE.md) & [PRODUCTION_DEPLOYMENT_CHECKLIST.md](file:///C:/Users/Ananya/FraudGraph-AI/competition/deployment/PRODUCTION_DEPLOYMENT_CHECKLIST.md).
