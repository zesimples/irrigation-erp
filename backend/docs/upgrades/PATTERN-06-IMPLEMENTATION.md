# Pattern 06 — ACL + Record Rules

## Implemented
- `RecordAccessService` with role-aware visibility constraints.
- Technician record rules:
  - Work orders: assigned only
  - Installed assets: installation/maintenance assignments only
  - Inventory balances: technician-owned locations only
- Service-level enforcement in:
  - `field-service.service.ts`
  - `installed-assets.service.ts`
  - `inventory.service.ts`

## Behavior
- Admin/coordinator/manager roles bypass technician restrictions.
- Non-admin saved/global domain filter usage still validated by ownership/scope.

## Tests
- `test/unit/record-access.service.spec.ts`
- Existing permission integration suites remain passing.
