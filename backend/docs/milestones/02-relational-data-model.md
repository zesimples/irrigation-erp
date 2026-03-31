# Milestone 2 — Relational Data Model

## Core Identity & Governance
- `User`
- `Role`
- `Permission`
- `UserRole` (M:N)
- `RolePermission` (M:N)
- `AuditLog`

## CRM
- `Customer`
- `CustomerContact`
- `CustomerSite`

## Sales
- `Quotation`
- `QuotationItem`
- `SalesOrder`
- `SalesOrderItem`

## Inventory + Serial
- `Product`
- `Warehouse`
- `InventoryBalance` (product + warehouse unique)
- `SerialUnit`
- `StockReservation`
- `StockReservationLine`
- `StockMovement`

## Installed Assets
- `InstalledAsset`
- `AssetHistoryEvent`

## Field Service
- `TechnicianProfile`
- `WorkOrder`
- `WorkOrderTask`

## Purchasing
- `Supplier`
- `PurchaseOrder`
- `PurchaseOrderItem`
- `GoodsReceipt`
- `GoodsReceiptLine`

## Critical Constraints
- `SalesOrder.quotationId` unique (one order per quotation).
- `InventoryBalance` unique composite `(productId, warehouseId)`.
- `CustomerSite` unique composite `(customerId, siteCode)`.
- `SerialUnit.serialNumber` globally unique.
- `InstalledAsset.serialUnitId` unique (one serial can back one asset).

## Enumerations
- Quotation / SalesOrder statuses
- WorkOrder types/statuses/priorities
- Reservation and Serial statuses
- Movement types
- PurchaseOrder statuses
- Asset event/status values

## Integrity Guarantees
- Stock reservation only from **available** stock (`onHand - reserved`).
- Installation consumes reservation and updates movement ledger.
- Maintenance completion writes `AssetHistoryEvent`.
- Work orders enforce type-specific requirements (e.g., maintenance requires asset).
