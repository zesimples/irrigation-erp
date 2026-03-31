# Pattern 09 — Upgrade / Migration Framework

## Implemented
- `UpgradeRun` model for version tracking and execution results.
- Upgrade registry + preflight checks:
  - `src/upgrades/upgrade.registry.ts`
  - `src/upgrades/upgrades.service.ts`
- APIs:
  - `GET /upgrades/registry`
  - `GET /upgrades/readiness`
  - `POST /upgrades/run`

## Preflight Checks
- Manifest integrity
- Seed baseline presence (users, products, warehouses)

## Data Captured
- migration notes
- preflight report
- result report
- run status, actor and timestamps

## Permissions
- `upgrades.read`
- `upgrades.execute`
