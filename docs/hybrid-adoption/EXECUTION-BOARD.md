# Hybrid Adoption Execution Board (4 Weeks)

## Objective
Improve maintainability, admin productivity, and delivery speed in the irrigation ERP while preserving irrigation-core workflows and traceability guarantees.

## Constraints (Hard)
- No MongoDB migration.
- No full platform rewrite.
- Preserve serial traceability, installed asset history, technician mobile close flow, photos/signature hooks.
- Keep irrigation domain logic modular and isolated.
- IDURAR inspiration is conceptual only (no direct code transplant).

## Teams / Owners
- **Platform Architecture**: Backend Lead + Tech Lead
- **Backoffice UX**: Frontend Lead
- **Domain Safety**: QA Lead + Product Owner
- **Operations Readiness**: DevOps Lead + Support Lead

---

## Week 1 — Strategy, Board, and Scaffold Foundations

### Milestones
- **M1**: Execution board + ADRs
- **M2**: Backend internal admin scaffold (low-risk entities)

### Tasks
1. Publish execution board and architecture decisions.
2. Define low-risk entity scope (`suppliers`, `quote-bundle-templates`, `domain-filters`).
3. Implement generic backend scaffold module:
   - entity registry
   - reusable list/get/create/update
   - validation hooks
   - permission hooks
   - audit logging integration
4. Wire module manifests and CI hooks.

### Acceptance Criteria
- Execution board and ADR set approved.
- Backend scaffold operational at `/admin/scaffold/*`.
- Validation + permission + audit hooks demonstrated in code and tests.

---

## Week 2 — Frontend Scaffold + Low-Risk Migration

### Milestones
- **M3**: Frontend internal admin scaffold
- **M4**: Migrate at least 3 low-risk admin screens

### Tasks
1. Build reusable UI patterns:
   - action bar
   - persisted filters
   - ergonomic data table (compact mode + sticky headers)
   - scaffold form wrapper
2. Migrate low-risk screens:
   - `/settings/admin/suppliers`
   - `/settings/admin/quote-bundles`
   - `/settings/admin/domain-filters`
3. Add navigation entry and admin workspace hub page.

### Acceptance Criteria
- Reusable scaffold components in production code.
- At least 3 migrated screens using scaffold patterns.
- Status badges + filter persistence + table ergonomics active.

---

## Week 3 — Office UX Acceleration + Regression Guardrails

### Milestones
- **M5**: CRM/Sales UX acceleration (non-critical flows)
- **M6**: Regression suite for 6 critical workflows

### Tasks
1. CRM acceleration:
   - one-submit customer + starter site flow
   - quick action from customer row to quotation composer
2. Sales acceleration:
   - one-click “Fast-track SO” (submit+approve+convert)
   - line duplication quick action in quote composer
3. Build explicit automated regression suite for workflows 1..6.
4. Ensure CI fails on regression suite failures.

### Acceptance Criteria
- Measurable click reductions documented.
- Regression tests cover all 6 critical workflows.
- CI runs dedicated regression job/step.

---

## Week 4 — Interoperability + Rollout Readiness

### Milestones
- **M7**: Data interoperability adapters + dry-run validation
- **M8**: Rollout pack, rollback playbook, go/no-go checklist

### Tasks
1. Implement adapter interface and adapters for office datasets:
   - customers
   - suppliers
   - quote bundles
2. Add import validate endpoints + dry-run import execution.
3. Add mapping + integrity-check documentation.
4. Publish phased rollout, rollback, and operational checkpoint pack.

### Acceptance Criteria
- Import/export adapters available without schema migration.
- Dry-run validator catches duplicates, required fields, and FK mismatches.
- Rollout/rollback runbooks and go/no-go checklist approved.

---

## Milestone Tracking
| Milestone | Status | Owner | Evidence |
|---|---|---|---|
| M1 | ✅ Completed | Platform Architecture | `docs/hybrid-adoption/ADRs/*`, execution board |
| M2 | ✅ Completed | Platform Architecture | `src/admin-scaffold/*` |
| M3 | ✅ Completed | Backoffice UX | `src/components/admin-scaffold/*` |
| M4 | ✅ Completed | Backoffice UX | `/settings/admin/{suppliers,quote-bundles,domain-filters}` |
| M5 | ✅ Completed | Backoffice UX + Product | CRM/Sales page updates |
| M6 | ✅ Completed | Domain Safety | `test/unit/critical-workflows-regression.spec.ts` |
| M7 | ✅ Completed | Platform Architecture | `src/data-interoperability/*` |
| M8 | ✅ Completed | Operations Readiness | rollout/rollback/checklist docs |

## Done Definition (Global)
- Code merged with tests.
- No critical workflow regressions.
- CI green (backend typecheck/build/tests, frontend lint/build).
- Milestone report written and shared.
