# Milestone 11 — Production Hardening Sprint (M1..M5)

## Scope completed
This sprint hardened the backend across authentication, inventory resilience, traceability, data integrity, and critical tests.

---

## M1) Production authentication
### Delivered
- Replaced `x-user-id` impersonation with JWT Bearer auth guard.
- Added auth endpoints:
  - `POST /auth/login`
  - `POST /auth/refresh`
  - `POST /auth/logout`
  - `GET /auth/me`
- Implemented refresh-token persistence + rotation (`RefreshToken` table).
- Added access-token revocation (`AccessTokenRevocation` table).
- Added token version invalidation (`User.tokenVersion`) for global logout-all.
- Swagger switched to bearer scheme (`access-token`).

### Environment additions
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `JWT_ACCESS_TTL`
- `JWT_REFRESH_TTL`

---

## M2) Low-stock alert engine
### Delivered
- Implemented low-stock evaluation based on:
  - `available = quantityOnHand - quantityReserved`
  - threshold = `StockReorderRule.threshold` override OR `Product.reorderPoint`
- Persisted alerts with statuses `OPEN | ACKNOWLEDGED | RESOLVED` (`StockAlert`).
- Added manager-facing APIs:
  - `GET /inventory/alerts?status=...`
  - `POST /inventory/alerts/:alertId/ack`
- Added reorder-rule API:
  - `POST /inventory/reorder-rules`

---

## M3) Technician/van locations + traceability
### Delivered
- Added location model (`StockLocation`) with types:
  - `WAREHOUSE`, `TECHNICIAN_VAN`, `FIELD`
- Added transfer model:
  - `InventoryTransfer`, `InventoryTransferLine`
- Added serial trace model:
  - `SerialLocationHistory`
- Added serial current location field:
  - `SerialUnit.currentLocationId`
- Added APIs:
  - `POST /inventory/locations`
  - `GET /inventory/locations`
  - `POST /inventory/transfers`
  - `POST /inventory/serials/:serialUnitId/return`
- Reservation now supports source location (`sourceLocationId`) with warehouse compatibility fallback.

---

## M4) Data integrity hardening
### Delivered
- Added DB-level integrity checks (migration constraints), including:
  - Non-negative stock quantities
  - Reserved <= on-hand
  - Sales/purchase quantity consistency
  - Positive movement/receipt/reservation line quantities
- Added idempotency framework (`IdempotencyKey` table + service).
- Enforced idempotency key on critical mutations via `x-idempotency-key`:
  - Reserve stock
  - Complete installation
  - Receive purchase order
- Replaced random document numbering with sequence-based, collision-safe numbering (`DocumentSequence` + `DocumentNumberService`).

---

## M5) Critical test expansion
### Added/updated tests
- `test/unit/idempotency.service.spec.ts`
- `test/unit/request-user.guard.spec.ts`
- `test/unit/inventory-traceability.spec.ts`
- `test/integration/critical-permissions.integration.spec.ts`
- Updated auth/RBAC integration tests for Bearer/JWT guard behavior.

### Covered risk areas
- Race-condition/idempotency replay/in-progress conflict handling
- Rollback/failure status recording for idempotent operations
- Critical endpoint permission matrix
- Stale token rejection
- Serial location trace integrity in transfer flow

---

## Endpoint security/contract changes
- `Authorization: Bearer <token>` now required on protected routes.
- `x-user-id` removed.
- `x-idempotency-key` required on:
  - `POST /inventory/sales-orders/:salesOrderId/reserve`
  - `POST /installed-assets/work-orders/:workOrderId/complete-installation`
  - `POST /purchasing/purchase-orders/:purchaseOrderId/receive`

---

## Migration notes
Migration added at:
- `prisma/migrations/20260326173000_production_hardening/migration.sql`

Key migration actions:
- New auth, idempotency, sequencing, location, transfer, alert, and serial-history tables.
- Movement enum extension (`TRANSFER`, `RETURN`).
- Backfill of warehouse default stock locations for existing data.
- Backfill mapping of `InventoryBalance.locationId`, `StockReservation.sourceLocationId`, and `SerialUnit.currentLocationId`.
- New DB integrity check constraints.

---

## Validation run
- `npm run prisma:generate` ✅
- `npm run build` ✅
- `npm test` ✅ (8 suites, 25 tests)
