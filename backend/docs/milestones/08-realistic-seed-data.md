# Milestone 8 — Realistic Seed Data

## Included
`prisma/seed.ts` provisions realistic baseline data:

- Roles, permissions, and role-permission mappings
- 6 operational users (admin, sales, inventory, field coordinator, technician, purchasing)
- Technician profile for assignment validation
- Warehouse (`MAIN`)
- Products (serialized and non-serialized)
- Initial balances + serial units
- Sample customer, site, and contact
- Sample supplier

## Operational Accounts for API Auth Testing
Authenticate via `POST /auth/login` using seeded emails (default password: `ChangeMe123!`):
- Admin: `admin@irri-erp.local`
- Sales: `sales@irri-erp.local`
- Inventory: `inventory@irri-erp.local`
- Field Coordinator: `field@irri-erp.local`
- Technician: `tech.ana@irri-erp.local`
- Purchasing: `purchasing@irri-erp.local`

## Seed Intent
Data mirrors realistic irrigation operations:
- Controllers/pumps/sensors with serial traceability
- Components (e.g., valves) as non-serialized stock
- Farm customer with operational site and contact
