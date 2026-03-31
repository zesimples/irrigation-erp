# Irrigation ERP Frontend (Next.js + TypeScript)

Production-oriented web frontend for `irrigation_erp_backend`.

## Implemented highlights
- JWT session via Next API proxy routes with secure HTTP-only cookies
- Login flow with 2FA challenge support (TOTP or backup code)
- Admin security settings page (`/settings/security`) for 2FA enrollment/rotation
- Password reset request/confirm public pages
- Role/permission-aware module navigation
- Activity + timeline widgets on CRM/Sales/Field/Assets detail pages
- Domain filter UI hooks (CRM, Work Orders, Inventory lists)
- Dashboard integration with backend KPI snapshots and async jobs
- Irrigation KPI pack cards (device health/freshness, MTTR, repeat failures)
- Installed asset digital twin + calibration forms in asset detail view
- Technician one-screen close flow with offline queue + retry strategy
- Purchasing predictive reorder recommendation panel
- Quote bundle template one-click apply in quotation creation
- Frontend health endpoint (`GET /api/health`)

## Auth routes handled by frontend API layer
- `POST /api/auth/login`
- `POST /api/auth/verify-2fa`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/password-policy`
- `POST /api/auth/password-reset/request`
- `POST /api/auth/password-reset/confirm`

## Setup
```bash
cd /home/ze_simples/.openclaw/workspace/irrigation_erp_frontend
npm install
cp .env.development.example .env.local
npm run dev
```

Open: `http://localhost:3001`

## Verification commands
```bash
npm run lint
BACKEND_URL=http://localhost:3000 NEXT_PUBLIC_APP_ENV=development npm run build
```

## Related backend upgrade docs
- `../irrigation_erp_backend/docs/upgrades/ODOO-INSPIRED-UPGRADE-PACK.md`
