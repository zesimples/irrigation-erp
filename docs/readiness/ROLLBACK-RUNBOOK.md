# Rollback Runbook (Wave 3)

Date: 2026-03-26  
Scope: rollback decisioning and execution for irrigation ERP production cutover.

## 1) Rollback triggers
Initiate rollback if any of these hold after deploy:
- Sustained 5xx above agreed SLO/error budget.
- Login/authentication flow unavailable or heavily degraded.
- Migration introduces blocking data access errors.
- Critical UI path unavailable (login/dashboard/API proxy).
- Security regression detected (CORS wildcard, missing auth limits, secret load failure).

## 2) Decision gates

### Gate R1 — Soft rollback (app-only)
Use when:
- DB schema is compatible with previous app version.
- Issue is isolated to app/edge config behavior.

Action:
1. Revert backend/frontend/nginx to last known good image/config.
2. Keep current DB state if migration is backward compatible.
3. Re-run smoke checks.

### Gate R2 — Full rollback (app + data restore)
Use when:
- Migration is destructive or app cannot function with migrated schema.
- Data corruption risk is present.

Action:
1. Stop write traffic.
2. Revert app images/config.
3. Restore DB from verified pre-release backup.
4. Validate API + auth + key business reads before reopening traffic.

---

## 3) Data safety cautions (must-follow)
- Do **not** run ad-hoc down migrations directly in production without tested script.
- Treat `prisma migrate deploy` as forward-only unless restore is prepared.
- If restore is needed, freeze writes first to avoid split-brain data state.
- Preserve failed-release artifacts/logs before cleanup for incident analysis.

---

## 4) Rollback execution checklist

## 4.1 Immediate stabilization
1. Announce incident + rollback intent.
2. Pause release automation and non-essential jobs.
3. Capture current metrics/log snapshots for RCA.

## 4.2 App/config rollback steps
1. Redeploy previous backend image.
2. Redeploy previous frontend image.
3. Reapply previous nginx config.
4. Verify health:
   ```bash
   BASE_URL=https://erp.example.com bash scripts/release/release-smoke.sh
   ```

## 4.3 Database restore (if Gate R2)
1. Validate backup checksum.
2. Restore DB using approved runbook:
   - `docs/readiness/DB-BACKUP-RESTORE-RUNBOOK.md`
3. Re-run migration status check and smoke tests.

## 4.4 Secret rollback (if secret change caused failure)
1. Repoint to previous secret version in manager.
2. Restart affected workloads.
3. Validate startup readiness and auth/login.

---

## 5) Exit criteria after rollback
- `/health/ready` stable.
- Login + `/auth/me` smoke passes.
- Frontend `/login` and critical app routes reachable.
- Error rate back to pre-release baseline.
- Incident timeline + preliminary RCA recorded.

---

## 6) Post-rollback actions
- Open incident report with timestamps, owner actions, and impact.
- Decide whether to hotfix and reattempt or postpone release.
- Update readiness scorecard and checklist to prevent repeat trigger.
