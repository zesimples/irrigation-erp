# Pattern 10 — Demo + Deterministic Factories

## Implemented
- Deterministic UAT factory:
  - `prisma/factories/uat-scenario.factory.ts`
  - Exported generator + `seedUatScenario(...)`
- Seed integration:
  - `prisma/seed.ts` now invokes deterministic scenario generation.
- Added realistic UAT entities:
  - additional customers + sites
  - approved quotation + reserved sales order
  - assigned installation work order
  - issued purchase order

## Tests
- `test/unit/uat-factory.spec.ts` validates deterministic behavior.
- Additional unit suites added for:
  - manifest registry
  - state machine
  - domain filter DSL
  - record-level rules

## Migration alignment
- Works with `20260327003000_odoo_upgrade_pack` migration.
