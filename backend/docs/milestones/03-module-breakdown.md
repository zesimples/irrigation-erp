# Milestone 3 — Module Breakdown

## CRM Module
**Responsibilities**
- Customer onboarding
- Site registration
- Contact management

**Endpoints**
- `GET /crm/customers`
- `GET /crm/customers/:customerId`
- `POST /crm/customers`
- `POST /crm/customers/:customerId/sites`
- `POST /crm/customers/:customerId/contacts`

## Sales Module
**Responsibilities**
- Create quotations
- Submit/approve quotations
- Convert approved quotation into sales order

**Endpoints**
- `POST /sales/quotations`
- `POST /sales/quotations/:id/submit`
- `POST /sales/quotations/:id/approve`
- `POST /sales/quotations/:id/convert-to-order`
- `GET /sales/orders`
- `GET /sales/orders/:id`

## Inventory + Serial Module
**Responsibilities**
- Product and warehouse masters
- Inbound stock adjustments
- Reserve stock against sales orders
- Track stock balances

**Endpoints**
- `POST /inventory/products`
- `POST /inventory/warehouses`
- `POST /inventory/stock/adjust-inbound`
- `POST /inventory/sales-orders/:id/reserve`
- `GET /inventory/balances`

## Installed Assets Module
**Responsibilities**
- Asset registry and history
- Complete installation from work order

**Endpoints**
- `GET /installed-assets`
- `GET /installed-assets/:id`
- `POST /installed-assets/work-orders/:id/complete-installation`

## Field Service Module
**Responsibilities**
- Work order lifecycle
- Technician assignment and execution
- Maintenance/repair closure with asset history impact

**Endpoints**
- `POST /field-service/work-orders`
- `GET /field-service/work-orders`
- `GET /field-service/work-orders/:id`
- `POST /field-service/work-orders/:id/assign-technician`
- `POST /field-service/work-orders/:id/start`
- `POST /field-service/work-orders/:id/complete`

## Purchasing Module
**Responsibilities**
- Supplier management
- Purchase order issue/receive flow
- Receiving updates inventory and serial stock

**Endpoints**
- `POST /purchasing/suppliers`
- `POST /purchasing/purchase-orders`
- `POST /purchasing/purchase-orders/:id/issue`
- `POST /purchasing/purchase-orders/:id/receive`
- `GET /purchasing/purchase-orders`
