# Milestone 9 — Essential Tests (Unit + Integration)

## Scope
Critical path coverage targets:
- Stock reservation rejects over-allocation
- Installation completion transitions and asset creation behavior
- End-to-end workflow orchestration endpoint shape and key transitions

## Test Layers
### Unit
- `WorkflowsService` orchestration sequence using mocked services.
- Domain-level guard behavior around unsupported work-order completion flow.

### Integration
- API-level smoke for `/health` and permissions gating.
- Core workflow integration contract test can run against a seeded PostgreSQL DB.

## Notes
- Tests are intentionally focused on the highest-risk lifecycle transitions.
- Additional coverage (pagination, filters, edge errors, race conditions) is part of hardening backlog.
