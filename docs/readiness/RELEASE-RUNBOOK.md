# Release Runbook (Wave 3)

Date: 2026-03-26  
Scope: staged production cutover for irrigation ERP backend + frontend + edge.

## 1) Roles and ownership
- **Release Commander**: owns timeline, gate decisions, and go/no-go.
- **Backend Owner**: migrations, API health, auth checks.
- **Frontend Owner**: web routing/login flow/UI smoke.
- **Platform Owner**: ingress/nginx, secrets, infra rollouts.
- **Observer/Scribe**: records evidence and timestamps.

## 2) Inputs required before window
- Approved change request + maintenance window.
- `docs/readiness/PRODUCTION-ENV-MANIFEST.md` finalized.
- `docs/readiness/GO-LIVE-CHECKLIST.md` prepared for live ticking.
- Verified backups and restore readiness (`DB-BACKUP-RESTORE-RUNBOOK.md`).
- Secret set provisioned and validated.

## 3) Preflight (T-24h to T-1h)

### 3.1 Static and deployment checks
```bash
cd /home/ze_simples/.openclaw/workspace
bash scripts/release/preflight-check.sh --skip-local-ci
bash scripts/ci/go-live-gate-check.sh
```

### 3.2 Secret readiness check
For env provider:
```bash
NODE_ENV=production SECRETS_PROVIDER=env \
  bash scripts/readiness/check-secrets.sh --provider env --env production
```

For file provider:
```bash
NODE_ENV=production SECRETS_PROVIDER=file SECRETS_FILE_DIR=/run/secrets \
  bash scripts/readiness/check-secrets.sh --provider file --env production --secrets-dir /run/secrets
```

### 3.3 Dress rehearsal confidence (recommended)
```bash
bash scripts/release/staging-dress-rehearsal.sh
```

**Gate A (Preflight Go/No-Go)**
- GO only if all above checks pass and no unresolved P0 findings.

---

## 4) Production deployment procedure (window execution)

### Step 1: Freeze and backup
1. Announce release start in ops channel.
2. Freeze non-release deployments.
3. Trigger fresh DB backup + checksum evidence.

### Step 2: Apply secrets/config
1. Update secrets in target secret manager.
2. Confirm provider mounts/variables are visible to workloads.
3. For file mode, enforce `SECRETS_FILE_FALLBACK_TO_ENV=false`.
4. Validate secret integrity using `check-secrets.sh` in production context.

### Step 3: Deploy order
1. **Backend (no traffic shift yet if possible).**
2. Run DB migration:
   ```bash
   # run in backend release image/pod
   npm run prisma:deploy
   ```
3. Optional controlled seed for non-prod only. (Do **not** seed production unless explicitly approved.)
4. **Frontend deployment** against upgraded backend.
5. **Nginx/edge config deployment** (if changed).

### Step 4: Smoke verification
```bash
BASE_URL=https://erp.example.com \
SMOKE_TEST_USER='<smoke-user>' \
SMOKE_TEST_PASSWORD='<smoke-pass>' \
SMOKE_ALLOWED_ORIGIN='https://erp.example.com' \
bash scripts/release/release-smoke.sh
```

### Step 5: Post-deploy operational checks (15–30 min)
- Watch 5xx rate, auth failures, reset flow failures.
- Confirm `auth_rate_limiter_mode_total{mode="redis"}` increases.
- Confirm request-id correlation from edge -> backend logs.
- Confirm no spike in `notifications_email_delivery_total{result="failure"}`.

**Gate B (Cutover Go/No-Go)**
- GO if smoke + operational checks pass.
- NO-GO if auth, migrations, or elevated 5xx persists beyond agreed threshold.

---

## 5) Safe automation map
- `scripts/release/preflight-check.sh`: lightweight release readiness.
- `scripts/readiness/check-secrets.sh`: required secret existence/format checks.
- `scripts/release/release-smoke.sh`: gateway/API/auth/security header smoke.
- `scripts/release/staging-dress-rehearsal.sh`: production-like dry-run on local staging stack.

Automation intentionally avoids destructive production actions (no auto-rollback, no forced DB restore).

---

## 6) Evidence to capture
- Preflight command output.
- Migration output (`prisma migrate deploy`).
- Smoke script output and timestamp.
- Dashboard screenshots (errors/latency/auth metrics).
- Final gate decision and release sign-off.
