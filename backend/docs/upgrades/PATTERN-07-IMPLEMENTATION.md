# Pattern 07 — Computed Fields + Stored Snapshots

## Implemented
- `KpiSnapshot` model.
- `KpiSnapshotsService` computes and stores global counters:
  - open work orders
  - low-stock alerts
  - pending purchase orders
  - open activities
- Dashboard API:
  - `GET /dashboard/kpi-snapshot`
  - `POST /dashboard/kpi-snapshot/refresh`

## Refresh Triggers
- Work order create/assign/start/complete
- Installation completion flow
- Purchase order issue/receipt
- Activity create/complete/follow-up
- Inventory operations affecting alerts/availability

## Frontend
- Dashboard now reads stored snapshot via API.

## Permissions
- `dashboard.read`
- `dashboard.refresh`
