# Pattern 05 — Server-Side Domain Filters

## Implemented
- `DomainFilter` model + `DomainFilterScope`.
- Safe DSL parser (`DomainFilterDslService`) with allowlisted fields/operators.
- Saved filters service/controller (`src/domain-filters/*`).

## API
- `POST /domain-filters`
- `GET /domain-filters`

## Applied Lists
- CRM customers (`/crm/customers`)
- Work orders (`/field-service/work-orders`)
- Inventory balances (`/inventory/balances`)

Query support:
- `filterId=<savedFilterId>`
- `domain=<inline-json-dsl>`

## Frontend hooks
- `src/components/filters/domain-filter-bar.tsx`
- Embedded in CRM list, Work Orders list, Inventory list.

## Permissions
- `domain_filters.read`
- `domain_filters.write`
