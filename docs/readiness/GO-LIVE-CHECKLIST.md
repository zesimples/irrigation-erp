# Go-Live Checklist (Wave 3)

Date: 2026-03-26

## A) Pre-window (T-24h to T-1h)
- [ ] `bash scripts/ci/go-live-gate-check.sh` passed
- [ ] `bash scripts/release/preflight-check.sh --skip-local-ci` passed
- [ ] Secret set validated with `scripts/readiness/check-secrets.sh`
- [ ] Dress rehearsal completed and reviewed (`scripts/release/staging-dress-rehearsal.sh`)
- [ ] Latest backup completed + checksum verified
- [ ] Rollback owner assigned and on standby
- [ ] Release/rollback communication channels confirmed

## A.1) Secret provisioning checklist (env/file compatible)
1. [ ] Create/rotate required secrets in secret manager: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `APP_ENCRYPTION_KEY`, `SMTP_PASSWORD`, DB/Redis passwords.
2. [ ] For `SECRETS_PROVIDER=file`: mount files under `/run/secrets/<SECRET_NAME>` with read-only permissions.
3. [ ] For `SECRETS_PROVIDER=env`: inject variables via deployment platform secret references (never plaintext in manifests).
4. [ ] Ensure `SECRETS_FILE_FALLBACK_TO_ENV=false` for production.
5. [ ] Validate production set:
   - env mode: `NODE_ENV=production SECRETS_PROVIDER=env bash scripts/readiness/check-secrets.sh --provider env --env production`
   - file mode: `NODE_ENV=production SECRETS_PROVIDER=file SECRETS_FILE_DIR=/run/secrets bash scripts/readiness/check-secrets.sh --provider file --env production --secrets-dir /run/secrets`
6. [ ] Record secret version IDs used for this release (for rollback traceability).

## B) Start of release window
- [ ] Change freeze announced
- [ ] Last pre-release health baseline captured
- [ ] Migration window started and timestamp recorded

## C) Deployment sequence
- [ ] Production secrets/config applied
- [ ] Backend deployed
- [ ] `npm run prisma:deploy` executed successfully
- [ ] Frontend deployed
- [ ] Nginx/edge config deployed (if changed)

## D) Immediate smoke (must pass)
- [ ] `BASE_URL=<prod-url> bash scripts/release/release-smoke.sh` passed
- [ ] Login + `/auth/me` passed with smoke account
- [ ] Frontend `/login` reachable
- [ ] Security headers present at edge
- [ ] CORS allowlist behavior validated

## E) Post-deploy monitoring (15–30 min)
- [ ] No sustained 5xx regression
- [ ] `auth_rate_limiter_mode_total{mode="redis"}` observed
- [ ] No spike in `notifications_email_delivery_total{result="failure"}`
- [ ] Request-id traceable across edge/backend logs
- [ ] On-call accepted steady-state handover

## F) Rollback gates
- [ ] Rollback trigger thresholds reviewed before close
- [ ] If rollback required, followed `ROLLBACK-RUNBOOK.md`
- [ ] Incident timeline captured (if rollback or major issue)

## G) Closure
- [ ] Gate decision logged as GO
- [ ] Stakeholder communication sent
- [ ] `WAVE3-GO-LIVE-REPORT.md` finalized with evidence
