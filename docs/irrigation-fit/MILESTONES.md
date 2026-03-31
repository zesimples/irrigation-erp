# Irrigation Fit Sprint v1 — Milestones

## Status Summary

- ✅ **M1 — Telemetry integration foundation**
- ✅ **M2 — Alert-to-work-order automation**
- ✅ **M3 — Asset digital twin enrichment**
- ✅ **M4 — Technician mobile flow improvements**
- ✅ **M5 — Spare-parts + replenishment intelligence v1**
- ✅ **M6 — Irrigation KPI dashboard pack**
- ✅ **M7 — Commercial acceleration (quote bundles)**
- ✅ **M8 — Warranty/contract checks in service flow**

---

## M1 — Telemetry integration foundation

Implemented:
- Integration boundary module: `irrigation_erp_backend/src/integrations/equipment-provider/`
  - `equipment-provider.types.ts`
  - `equipment-provider.registry.ts`
  - `mock-equipment-provider.service.ts`
- Telemetry domain module: `irrigation_erp_backend/src/telemetry/`
  - ingestion endpoint + provider selection
  - normalized station/probe ingestion path
- Prisma models:
  - `TelemetryDevice`, `TelemetrySample`, `TelemetryRetentionPolicy`
- Device health aggregation fields:
  - `lastSeenAt`, `lastBatteryPct`, `lastSignalPct`, `stale`, `healthStatus`

Retention approach:
- configurable policy table (`TelemetryRetentionPolicy`)
- apply endpoint deleting aged normalized samples per provider policy.

## M2 — Alert-to-work-order automation

Implemented:
- Rule model: `TelemetryAlertRule`
- Event model: `TelemetryAlertEvent`
- Rule engine in `TelemetryService.evaluateRulesAndCreateWorkOrders()` for:
  - no-data timeout
  - battery low
  - signal low
  - sensor out-of-range
  - sensor drift
- Config dimensions:
  - equipment type
  - customer/site overrides
- Work-order automation:
  - auto-creates prioritized WOs
  - keeps trace via `TelemetryAlertEvent.triggeredWorkOrderId`

## M3 — Asset digital twin enrichment

Implemented:
- Installed asset model enrichment:
  - `firmwareVersion`, `installationDepthCm`, `irrigationZone`
  - `cropContext`, `soilContext`
  - `lastCalibrationAt`, `calibrationIntervalDays`
- Calibration history model:
  - `InstalledAssetCalibration`
- Backend APIs:
  - `PATCH /installed-assets/:assetId/digital-twin`
  - `POST /installed-assets/:assetId/calibrations`
- Frontend asset detail:
  - digital twin display/edit
  - calibration history + add form

## M4 — Technician mobile flow improvements

Implemented:
- Backend close payload support:
  - `CompleteWorkOrderDto.closeReport`
  - `CompleteInstallationDto.closeReport`
  - persisted in `WorkOrderCloseReport`
- Frontend one-screen close flow:
  - checklist
  - photo hooks
  - signature hooks
  - parts used lines
- Offline queue v1:
  - localStorage queue (`irrigation_close_queue_v1`)
  - queued submission when offline/failure
  - retry button + automatic retry when online

## M5 — Spare-parts and replenishment intelligence v1

Implemented:
- Predictive recommendation engine:
  - endpoint `GET /purchasing/reorder-recommendations`
  - factors:
    - recent stock movements
    - close-report parts usage (failure pattern signal)
    - reorder threshold baseline
- Frontend purchasing dashboard:
  - recommendation table + confidence + rationale

## M6 — Irrigation KPI dashboard pack

Implemented:
- Materialized snapshot model:
  - `IrrigationKpiMaterializedSnapshot`
- Backend snapshot computation:
  - active devices by status
  - stale devices + average freshness
  - MTTR by equipment type
  - repeat failures by model
- APIs:
  - `GET /dashboard/irrigation-kpi-snapshot`
  - `POST /dashboard/irrigation-kpi-snapshot/refresh`
- Frontend dashboard cards:
  - reliability status metrics
  - MTTR + repeat failures panel

## M7 — Commercial acceleration

Implemented:
- Quote bundle data model:
  - `QuoteBundleTemplate`, `QuoteBundleTemplateItem`
- Backend route:
  - `GET /sales/quote-bundles`
- Frontend quotations:
  - bundle selector
  - **one-click apply** to quotation line items

## M8 — Warranty/contract checks in service flow

Implemented:
- Service contract models:
  - `ServiceContract`
  - `ServiceContractVisit`
- Work order relation:
  - `WorkOrder.serviceContractId`
- Coverage checks surfaced in service flow:
  - backend: `GET /field-service/work-orders/:id/coverage`
  - work order detail includes `coverage`
  - frontend renders warranty + contract remaining visits
- Included visit tracking:
  - contract visits consumed on work-order completion when eligible

---

## Migration

- Added migration:
  - `irrigation_erp_backend/prisma/migrations/20260327094500_irrigation_fit_sprint_v1/migration.sql`
- Prisma schema updated for all Sprint v1 entities and relations.
