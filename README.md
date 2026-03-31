# Irrigation ERP

Production-oriented ERP for irrigation equipment operations — monorepo containing backend and frontend.

## Structure

```
irrigation-erp/
├── backend/          # NestJS + Prisma + PostgreSQL API
├── frontend/         # Next.js + TypeScript web app
├── docs/             # Runbooks, upgrade packs, deployment guides
├── deployment/       # Nginx configs and infra assets (staging/production)
├── docker-compose.yml            # Local development stack
└── docker-compose.staging.yml    # Staging stack
```

## Quick Start

### Backend
```bash
cd backend
cp .env.development.example .env
npm install
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run start:dev
```

API: `http://localhost:3000`  
Swagger: `http://localhost:3000/api/docs`  
Health: `http://localhost:3000/health`

### Frontend
```bash
cd frontend
cp .env.development.example .env.local
npm install
npm run dev
```

App: `http://localhost:3001`

### Full stack with Docker Compose
```bash
docker compose up
```

## Key Features

- JWT auth with refresh rotation + TOTP 2FA (admin)
- Password reset via email
- Distributed auth rate limiting (Redis / local fallback)
- Structured JSON logs + request correlation IDs
- Prometheus metrics + health/liveness/readiness probes
- Odoo-inspired business layer: state machines, activities/chatter, domain filters, KPI snapshots, async jobs
- Irrigation telemetry: device/sample ingestion, alert rules, auto work-order creation
- Installed asset digital twin + calibration history
- Service contracts + warranty/coverage checks
- Quote bundle templates + predictive purchasing recommendations

## Documentation

- [DB Backup & Restore Runbook](docs/readiness/DB-BACKUP-RESTORE-RUNBOOK.md)
- [Secrets Rotation Runbook](docs/readiness/SECRETS-ROTATION-RUNBOOK.md)
- [2FA Recovery Runbook](docs/readiness/TWO-FA-RECOVERY-RUNBOOK.md)
- [Odoo-Inspired Upgrade Pack](backend/docs/upgrades/ODOO-INSPIRED-UPGRADE-PACK.md)

## Environment Setup

Copy the appropriate example file and fill in your values:

| File | Purpose |
|------|---------|
| `backend/.env.development.example` | Local development |
| `backend/.env.staging.example` | Staging environment |
| `backend/.env.production.example` | Production environment |
| `frontend/.env.development.example` | Local development |
| `frontend/.env.staging.example` | Staging environment |
| `frontend/.env.production.example` | Production environment |
