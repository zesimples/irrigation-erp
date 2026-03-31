# Milestone 4 — Critical Workflows

## Core End-to-End Workflow (Implemented)
`client -> quotation -> sales order -> stock reservation -> technician assignment -> installation -> installed asset history -> maintenance work order update`

### 1) Client + Quotation
- CRM customer/site/contact exists.
- Sales creates quotation with validated product lines.

### 2) Quotation Governance
- Quotation transitions: `DRAFT -> SUBMITTED -> APPROVED`.
- Approved quotation converts once into a sales order.

### 3) Stock Reservation
- Only confirmed/reservable order can reserve stock.
- Reservation checks available quantity (`onHand - reserved`).
- Serialized products reserve specific serial units and mark them `RESERVED`.

### 4) Technician Assignment
- Installation work order created against sales order.
- Assignment validates technician profile + active user.

### 5) Installation Completion
- Installation completion consumes reserved stock.
- Creates installed assets (serial-linked when applicable).
- Writes `AssetHistoryEvent(INSTALLED)`.
- Updates sales order fulfillment status.

### 6) Maintenance Update
- Maintenance work order references installed asset.
- Completion writes `AssetHistoryEvent(MAINTENANCE)`.

## Failure/Protection Rules
- Cannot over-reserve beyond available stock.
- Cannot complete maintenance without target asset.
- Cannot close installation from generic work-order endpoint.
- No hidden state transitions outside explicit service methods.
