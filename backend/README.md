# Irrigation ERP Backend (NestJS + Prisma + PostgreSQL)

Production-oriented backend-first ERP for irrigation equipment operations, implemented as a modular monolith.

## Highlights
- JWT auth with refresh rotation and access revocation
- Admin **production-grade TOTP 2FA** with enrollment + backup codes
- Password reset via email provider abstraction (local-dev + SMTP)
- Distributed auth rate limiting (Redis mode with local fallback)
- Secrets abstraction (`env` or mounted file provider) + startup readiness checks
- Structured JSON logs + request correlation IDs (`x-request-id`)
- Prometheus metrics endpoint (`GET /metrics`)
- Health, liveness and readiness probes (`/health`, `/health/live`, `/health/ready`)
- Odoo-inspired business upgrades:
  - module manifest contract
  - state machine + transition audit
  - activities + chatter timeline
  - domain filters + record-level rules
  - KPI snapshots + async jobs queue
  - upgrade/readiness registry + deterministic UAT factories
- Irrigation Fit Sprint v1 additions:
  - provider-agnostic telemetry boundary (`src/integrations/equipment-provider`)
  - normalized telemetry devices/samples + retention policy
  - telemetry alert rules/events with auto work-order creation
  - irrigation materialized KPI snapshot (`/dashboard/irrigation-kpi-snapshot`)
  - installed asset digital twin + calibration history
  - service contracts + warranty/coverage checks in work-order flow
  - quote bundle templates + predictive purchasing recommendations

## Quick Start
```bash
cp .env.development.example .env
npm install
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run start:dev
```

Open:
- Swagger: `http://localhost:3000/api/docs`
- Health: `http://localhost:3000/health`
- Readiness: `http://localhost:3000/health/ready`
- Metrics: `http://localhost:3000/metrics`

## Authentication endpoints
- `POST /auth/login`
- `POST /auth/verify-2fa`
- `GET /auth/2fa/status`
- `POST /auth/2fa/enroll/init`
- `POST /auth/2fa/enroll/confirm`
- `POST /auth/2fa/backup-codes/regenerate`
- `POST /auth/2fa/disable`
- `POST /auth/password-reset/request`
- `POST /auth/password-reset/confirm`
- `POST /auth/refresh`
- `POST /auth/logout`
- `GET /auth/me`

## Deployment assets
- Backend Dockerfile: `irrigation_erp_backend/Dockerfile`
- Frontend Dockerfile: `irrigation_erp_frontend/Dockerfile`
- Staging compose baseline: `docker-compose.staging.yml`
- Nginx reverse proxy baseline: `deployment/staging/nginx/nginx.conf`

## Verification commands
```bash
npm run prisma:generate
npm run prisma:validate
npm run build
npm test
npm run smoke:deployment
```

## Irrigation telemetry quick checks
```bash
# ingest mock-local station/probe payloads
curl -X POST http://localhost:3000/telemetry/ingest -H "Authorization: Bearer <token>" -H "Content-Type: application/json" -d '{"providerKey":"mock-local"}'

# evaluate alert rules and auto-create work orders
curl -X POST http://localhost:3000/telemetry/alerts/evaluate -H "Authorization: Bearer <token>"

# inspect materialized irrigation KPI snapshot
curl http://localhost:3000/dashboard/irrigation-kpi-snapshot -H "Authorization: Bearer <token>"
```

## Runbooks and readiness docs
- `../docs/readiness/DB-BACKUP-RESTORE-RUNBOOK.md`
- `../docs/readiness/SECRETS-ROTATION-RUNBOOK.md`
- `../docs/readiness/TWO-FA-RECOVERY-RUNBOOK.md`
- `../docs/readiness/WAVE2-IMPLEMENTATION-REPORT.md`
- `docs/upgrades/ODOO-INSPIRED-UPGRADE-PACK.md`
- `docs/upgrades/PATTERN-01-IMPLEMENTATION.md` ... `PATTERN-10-IMPLEMENTATION.md`
