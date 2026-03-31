# Pattern 02 — State Machine Discipline

## Implemented
- New state machine module:
  - `src/state-machine/state-machine.config.ts`
  - `src/state-machine/state-machine.service.ts`
  - `src/state-machine/state-machine.controller.ts`
- Transition audit persistence model: `StateTransitionEvent`.
- Explicit transition maps for:
  - QUOTATION
  - SALES_ORDER
  - WORK_ORDER
  - PURCHASE_ORDER
- Applied in services:
  - `sales.service.ts`
  - `inventory.service.ts`
  - `field-service.service.ts`
  - `installed-assets.service.ts`
  - `purchasing.service.ts`

## API
- `GET /state-machine/:entityType/:entityId/transitions`

## Permissions
- `platform.transitions.read`
