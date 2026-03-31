# Irrigation ERP Production Readiness Sprint Plan

## Objective
Move the irrigation ERP from MVP to a production-ready baseline across backend (`irrigation_erp_backend`) and frontend (`irrigation_erp_frontend`) without breaking existing workflows.

## Guiding principles
- Security-first defaults and fail-fast startup behavior
- Observable by default (logs, request correlation, metrics)
- Operational readiness (runbooks, health probes, smoke tests)
- Incremental architecture (additive changes, compatibility preserved)

---

## Wave status summary

### Wave 1 (P0) — ✅ Completed
Delivered baseline auth hardening, env validation, observability, backup runbook, and CI/smoke checks.

### Wave 2 (P1) — ✅ Completed (current)
1. **2FA production implementation**
   - TOTP enrollment/init + confirm endpoints
   - backup code generation/consumption/regeneration
   - admin security page (`/settings/security`)
   - encrypted secret storage with application encryption key
2. **Password reset delivery integration**
   - email provider abstraction (local + SMTP)
   - reset request/confirmation templates
   - anti-abuse throttles + generic response semantics
3. **Distributed rate limiting**
   - Redis-backed limiter mode + local fallback
   - applied to login, 2FA verify, password reset request/confirm
4. **Secrets management readiness**
   - secrets provider abstraction (`env`/`file`) + startup checks
   - rotation runbook with operational caveats
5. **Deployment hardening**
   - backend/frontend Dockerfiles
   - staging `docker-compose` stack (postgres, redis, backend, frontend, nginx)
   - readiness/liveness endpoints and reverse proxy baseline config
   - CORS allowlist and secure HTTP headers baseline
6. **Observability expansion**
   - expanded metrics (`notifications_email_delivery_total`, `auth_rate_limiter_mode_total`)
   - dashboard/alerts/log standards spec document
7. **Wave 2 tests**
   - 2FA service flow tests
   - password reset email delivery tests
   - redis/local limiter behavior tests
   - deployment smoke script baseline

### Wave 3 (P2) — ✅ Completed (go-live cutover readiness)
Delivered:
1. **Production environment manifest finalization**
   - Component matrix completed for backend/frontend/nginx/postgres/redis
   - Required vs optional fields, secure defaults, and rotation cadence guidance documented
2. **Secret provisioning checklist + validation tooling**
   - Step-by-step provisioning flow documented in go-live/release docs
   - Secret verification script added for env/file providers with format checks
3. **Formal release + rollback runbooks**
   - Preflight, migration window, deploy order, smoke, and post-checks documented
   - Rollback decision gates and data safety cautions documented
4. **Production-like dress rehearsal execution**
   - Local staging dry-run automated and executed (compose + migrate + seed + smoke)
5. **Hardening final pass**
   - Production env validation tightened (HTTPS/CORS/rate-limit/metrics/log-level controls)
   - Edge auth route throttling and frontend security headers reinforced
   - Request-id/metrics/log readiness verified for on-call diagnosis
6. **Quality gates in CI**
   - Go-live gate script integrated into local CI + GitHub workflow
7. **Wave 3 reporting artifacts**
   - Comprehensive go-live report, manifest, runbooks, and checklist delivered

Remaining risks / follow-up backlog:
1. JWT key rotation with multi-key `kid` support and grace windows (still pending)
2. OpenTelemetry tracing + service graph + trace sampling policy
3. Security scanning pipeline (SAST/DAST/dependency/license/SBOM signing)
4. Backup automation with scheduled restore drills and RTO/RPO evidence
5. Progressive deployment strategy (blue/green or canary)
6. Incident response escalation matrix drill with explicit staffing roster
7. Performance/load regression suite in CI

---

## Exit criteria for production baseline
- Startup fails on invalid config or missing required secrets
- Login and password reset routes resist brute-force and abuse
- Admin 2FA enrollment/verification/recovery paths are operational
- Structured logs + correlation IDs + metrics consumable by operations
- Liveness/readiness probes and staging deployment assets available
- Runbooks exist for backup/restore, secret rotation, and 2FA recovery
