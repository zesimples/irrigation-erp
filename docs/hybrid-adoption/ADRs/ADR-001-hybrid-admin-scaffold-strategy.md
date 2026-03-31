# ADR-001: Hybrid Admin Scaffold Strategy (Selective Adoption)

- **Status**: Accepted
- **Date**: 2026-03-27
- **Decision Owner**: Platform Architecture

## Context
The irrigation ERP contains mission-critical workflows with strict serial traceability and field-service constraints. Full-stack redesign would increase risk and delivery latency for office-facing improvements.

## Decision
Adopt a **hybrid strategy**:
1. Preserve irrigation-core domain modules and workflows as-is.
2. Introduce a reusable internal scaffold layer for **low-risk admin entities** only.
3. Reuse proven admin productivity concepts (generic CRUD, filter persistence, compact list ergonomics), implemented natively in current NestJS + Next.js architecture.

## Scope of Initial Adoption
- Suppliers
- Quote Bundle Templates
- Domain Filters

## Why This Decision
- Delivers immediate office productivity wins.
- Isolates change to low-risk surfaces.
- Avoids destabilizing core inventory/field-service/traceability logic.
- Keeps architecture coherent with existing Prisma/PostgreSQL stack.

## Consequences
### Positive
- Faster admin feature delivery.
- Less duplicated UI/API code.
- Better consistency in permissions, validation, and audit handling.

### Negative
- Two interaction styles temporarily coexist (legacy pages + scaffold pages).
- Requires disciplined governance to keep scaffold limited to low-risk entities.

## Guardrails
- No scaffold usage in critical workflows without explicit ADR.
- All scaffold writes must pass validation + permission + audit hooks.
- Regression suite must protect 6 critical end-to-end workflow contracts.
