# Hybrid Adoption Rollout Runbook

## Rollout Principles
1. Keep irrigation-core workflows untouched.
2. Roll out low-risk admin scaffold features first.
3. Validate critical workflow regression suite before each phase.
4. Use reversible steps with clear rollback checkpoints.

## Phase Plan

### Phase 0 — Preflight
- Confirm CI green (backend build/tests/regression + frontend lint/build).
- Confirm DB backup freshness and restore dry-run performed.
- Confirm feature documentation and support handoff complete.

### Phase 1 — Backend Scaffold Endpoints (Read-only smoke)
- Deploy backend with admin scaffold and interoperability modules enabled.
- Smoke test:
  - `GET /admin/scaffold/entities`
  - `GET /admin/scaffold/suppliers`
  - `GET /interoperability/adapters`
- Monitor errors and audit-log throughput.

### Phase 2 — Admin UI Enablement for Internal Users
- Release `/settings/admin/*` pages to admin role.
- Verify filter persistence and compact table mode.
- Validate create/update on low-risk entities only.

### Phase 3 — CRM/Sales UX Accelerators
- Enable fast actions for CRM and quotations.
- Validate one-submit customer+site and one-click quotation fast-track.
- Watch conversion and validation error rates.

### Phase 4 — Full Internal Availability
- Extend access to all backoffice admin users.
- Keep regression suite as release gate for every subsequent deploy.

## Post-Deploy Verification Checklist
- Admin scaffold endpoints healthy.
- No increase in critical API error rate.
- Workflow regression tests green in CI and latest release evidence attached.
- No drift in serial traceability or installed asset history records.
