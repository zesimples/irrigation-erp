# Secrets Rotation Runbook

Date: 2026-03-26
Owner: Platform / Security

## Scope
Secrets covered by Wave 2:
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `APP_ENCRYPTION_KEY`
- `SMTP_PASSWORD`

Secret providers supported:
- `SECRETS_PROVIDER=env`
- `SECRETS_PROVIDER=file` (mounted files under `SECRETS_FILE_DIR`)

## Preconditions
1. Maintenance window approved.
2. Backup and rollback plan ready.
3. New secrets generated with required entropy (>=32 chars for prod/staging).

## Rotation procedure

### A) Prepare new secret values
- Generate values in the enterprise secret manager.
- For file provider, update mounted files atomically.
- For env provider, update deployment secret variables.

### B) Deploy in staged order
1. Deploy backend with new secrets to staging.
2. Validate:
   - `/health/ready` returns `ready`
   - `/metrics` accessible
   - login + refresh flow works
   - password reset email sends
3. Promote to production during approved window.

### C) Post-rotation verification
- Check startup logs for `Secret provider readiness checks completed`.
- Validate auth session issuance and refresh.
- Confirm email notifications (`notifications_email_delivery_total{result="success"}`).
- Monitor auth errors for 30 minutes.

## Key notes
- Rotating `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` invalidates in-flight sessions once old tokens expire/reject.
- Rotating `APP_ENCRYPTION_KEY` requires coordinated migration if encrypted data must remain decryptable across keys.
  - Wave 2 implementation uses single active key; perform controlled reenrollment for encrypted 2FA secrets if key rotation is required.

## Rollback
- Revert to previous secret values/version in secret manager.
- Restart backend pods/containers.
- Re-run readiness checks.

## Evidence checklist
- [ ] Change request ID
- [ ] Staging validation output
- [ ] Production validation output
- [ ] Alert watch screenshot/log excerpt
