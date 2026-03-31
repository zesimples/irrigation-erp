# Milestone 1 — Full Architecture Proposal

## Objective
Build a production-oriented, backend-first internal ERP for an irrigation equipment business with **exactly 6 business modules**:
1. CRM
2. Sales
3. Inventory + Serial
4. Installed Assets
5. Field Service
6. Purchasing

## Architectural Principles
- **Strong transactional integrity** around stock, reservations, and installation lifecycle.
- **Module boundaries by domain**, not by technical layer only.
- **Single source of truth** in PostgreSQL via Prisma.
- **API-first design** with strict DTO validation and RBAC guards.
- **Auditability by default** for critical state transitions.

## Tech Stack
- Runtime: Node.js + TypeScript
- API framework: NestJS (modular monolith)
- ORM: Prisma
- Database: PostgreSQL
- Validation: class-validator + class-transformer
- API docs: Swagger/OpenAPI
- Tests: Jest + Supertest

## Bounded Contexts / Modules
### CRM
Manages customer master data, contacts, and installation sites.

### Sales
Quotation lifecycle, approval, and conversion to sales orders.

### Inventory + Serial
Products, warehouses, balances, serial units, stock reservations, stock movement ledger.

### Installed Assets
Represents assets installed at customer sites and lifecycle history events.

### Field Service
Work orders for installation and maintenance (assignment, progress, completion).

### Purchasing
Suppliers, purchase orders, goods receipt and stock replenishment.

## Cross-Cutting Capabilities
- **RBAC**: role + permission model with endpoint-level permission checks.
- **Audit Logs**: append-only `AuditLog` records for high-value actions.
- **Global validation pipe**: DTO whitelist/transform/forbidNonWhitelisted.
- **Traceability**: links between quotation → sales order → reservation → work order → installed asset history.

## Deployment Topology
- Single backend service (NestJS)
- Single PostgreSQL instance
- Optional reverse proxy/load balancer for production
- CI pipeline: lint/test/build/prisma migrate deploy

## Why Modular Monolith (vs microservices)
- Lower coordination and ops overhead for an internal ERP.
- Strong ACID workflows are easier with a single DB transaction boundary.
- Future extraction path remains open by module contract and API boundaries.
