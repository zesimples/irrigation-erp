# Fit-Gap to Implementation Map (Hybrid Adoption)

## Goal
Map office/admin productivity gaps against implemented hybrid actions while protecting irrigation-core domain integrity.

## Legend
- **Fit**: existing platform already supports pattern.
- **Gap**: missing capability or inconsistent UX/API behavior.
- **Implementation**: concrete delivered change.

---

## 1) Generic Admin CRUD for Low-Risk Data
- **Fit**: Existing modules already expose CRUD in isolated ways.
- **Gap**: Duplicated list/create/update logic, inconsistent validation and audit hooks.
- **Implementation**:
  - `irrigation_erp_backend/src/admin-scaffold/*`
  - Unified low-risk entity registry and CRUD orchestration.
  - Validation hooks + permission hooks + audit integration.

## 2) Reusable Frontend Admin Patterns
- **Fit**: Existing UI has components and status badges.
- **Gap**: Repetitive page-by-page list/filter/form behavior; filters not consistently persisted.
- **Implementation**:
  - `irrigation_erp_frontend/src/components/admin-scaffold/*`
  - Reusable action bar, persisted filters hook, ergonomic table, record form wrapper.

## 3) Migrate Low-Risk Screens
- **Fit**: Data models available and stable.
- **Gap**: Screens not standardized around shared scaffold.
- **Implementation**:
  - `/settings/admin/suppliers`
  - `/settings/admin/quote-bundles`
  - `/settings/admin/domain-filters`

## 4) CRM/Sales Office Flow Friction
- **Fit**: Core APIs for customers, sites, quotations, approvals, conversion already exist.
- **Gap**: Multi-step office actions required several manual clicks.
- **Implementation**:
  - CRM: one-submit customer + starter site flow.
  - CRM row quick action to prefilled quotation composer.
  - Sales: fast-track quotation -> SO one-click flow.
  - Sales: quotation line duplicate quick action.

## 5) Explicit Regression Contract for Critical Workflows
- **Fit**: Existing tests for selected service behaviors.
- **Gap**: No dedicated named regression suite for six critical workflows.
- **Implementation**:
  - `test/unit/critical-workflows-regression.spec.ts`
  - `test/unit/installed-assets.replacement-chain.spec.ts`
  - CI step `npm run test:regression` in workflow.

## 6) Data Interoperability Without Datastore Migration
- **Fit**: Existing module boundaries and relational models.
- **Gap**: No standardized adapter layer for office-data import/export and dry-run validation.
- **Implementation**:
  - `irrigation_erp_backend/src/data-interoperability/*`
  - Adapter interface + dataset-specific adapters (`customers`, `suppliers`, `quote-bundles`)
  - Export, validate, and import (dry-run default) endpoints.

## 7) Rollout and Release Readiness
- **Fit**: Existing readiness docs/runbooks.
- **Gap**: No hybrid-feature-specific phased rollout pack.
- **Implementation**:
  - Hybrid rollout/rollback/checklist/metrics docs under `docs/hybrid-adoption/`.

---

## Non-Negotiable Domain Preservation Validation
- Serial traceability chain: preserved (plus explicit replacement-chain test).
- Installed asset history continuity: preserved.
- Technician close-flow photos/signatures: preserved.
- Mongo migration: not performed.
