# FraudGraph AI — Production Deployment Readiness Checklist

*(Use this gate sheet only when the project owner explicitly authorizes live cloud deployment.)*

- [ ] **Supabase Pro Active (`$25/mo`):** Auto-pause disabled, daily backups enabled, region confirmed `ap-southeast-2`.
- [ ] **Colocated Compute Region:** FastAPI service hosted in Sydney (`ap-southeast-2`) on Render Standard (`2 GB+`) or Pro (`4 GB`) so Postgres RTT `<10 ms`.
- [ ] **Secrets Hygiene:** `SUPABASE_SECRET_KEY`, `DATABASE_URL`, and `GEMINI_API_KEY` set exclusively on backend server secrets manager; `grep` confirms zero secrets in Next.js client chunks.
- [ ] **Strict CORS & Headers:** `CORS_ALLOWED_ORIGINS` restricted exclusively to production HTTPS origin; `APP_ENV=production` disables `/api/docs`.
- [ ] **Artifact & Model Integrity:** All active `.joblib` bundles stored in private `models` bucket and verified via SHA-256 checksum on startup.
- [ ] **Security Audit Zero-CVE Gate:** `pip-audit --local` and `npm audit` re-run on release tag with `0` critical/high advisories.
- [ ] **Full E2E Smoke Test Against Staging:** Sign-in, Graph 3D/2D switch, XAI 3-layer attribution + KernelSHAP trigger, Case PDF creation + signed URL download verified clean.
- [ ] **Rollback Owner & Tag Documented:** Previous Docker image digest and Vercel deployment URL recorded prior to DNS cutover.
