# ADR-002: No Full Migration / No MongoDB Transition

- **Status**: Accepted
- **Date**: 2026-03-27
- **Decision Owner**: Platform Architecture + Product

## Context
A proposal considered broader migration options (including datastore and framework shifts) to gain admin speed. The irrigation ERP, however, already embeds deep PostgreSQL/Prisma transactional logic tied to serial units, stock, work orders, and auditability.

## Decision
- **Do not perform full platform migration.**
- **Do not migrate to MongoDB.**
- Continue with PostgreSQL + Prisma transactional model.
- Improve office/admin productivity through selective, modular enhancements.

## Rationale
1. Critical workflows depend on ACID-style cross-entity consistency.
2. Traceability chains (serial/location/history/asset events) are naturally relational.
3. Migration would divert capacity away from user-visible productivity improvements.
4. Risk profile is incompatible with current release timelines.

## Consequences
### Positive
- Preserves proven transactional behavior.
- Reduces delivery and operational risk.
- Focuses engineering effort on targeted value.

### Trade-offs
- Some legacy module boundaries remain and require gradual refactoring.
- Hybrid architecture requires stronger documentation and governance.

## Enforcement
- Any request for datastore migration requires new ADR + risk assessment.
- Interoperability requirements must be solved through adapters, not data store replacement.
- CI regression checks are mandatory before release.
