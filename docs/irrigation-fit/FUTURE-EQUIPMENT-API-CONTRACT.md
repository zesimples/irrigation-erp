# Future Equipment Provider API Contract (v1 boundary)

This document defines the swappable provider contract introduced in Sprint v1.

## Integration Boundary

Implemented boundary module:
- `irrigation_erp_backend/src/integrations/equipment-provider/`

Core files:
- `equipment-provider.types.ts` (contract)
- `equipment-provider.registry.ts` (provider lookup)
- `mock-equipment-provider.service.ts` (current local provider)

Telemetry service depends on this boundary, not on provider-specific HTTP code.

---

## Adapter Interface

```ts
interface EquipmentProviderAdapter {
  readonly key: string;
  pullStationTelemetry(): Promise<ProviderTelemetryStationRecord[]>;
}
```

### Station Record

```ts
interface ProviderTelemetryStationRecord {
  externalId: string;
  name: string;
  observedAt: string; // ISO-8601
  batteryPct?: number; // 0..100
  signalPct?: number; // 0..100
  equipmentType?: string;
  model?: string;
  customerCode?: string; // maps to Customer.code
  siteCode?: string; // maps to CustomerSite.siteCode (scoped by customer)
  metrics?: Record<string, number>; // station metrics
  probes: ProviderTelemetryProbeRecord[];
  raw?: Record<string, unknown>; // provider payload passthrough
}
```

### Probe Record

```ts
interface ProviderTelemetryProbeRecord {
  externalId: string;
  name: string;
  observedAt: string;
  batteryPct?: number;
  signalPct?: number;
  equipmentType?: string;
  model?: string;
  metrics: Record<string, number>; // normalized numeric metrics
  raw?: Record<string, unknown>;
}
```

---

## Mapping Points (Provider → ERP)

### Device identity
- Provider key + external id → `TelemetryDevice.providerKey/externalId` (unique pair)
- `deviceType`: station → `STATION`, probes → `PROBE`
- Probe parent linkage → `TelemetryDevice.parentDeviceId`

### Context
- `customerCode` → `Customer.code`
- `siteCode` + customer → `CustomerSite.customerId_siteCode`
- Optional asset linkage remains available through `TelemetryDevice.installedAssetId`

### Telemetry samples
- Each station/probe pull creates `TelemetrySample`
  - `observedAt`, `batteryPct`, `signalPct`, `metrics`, `rawPayload`

### Health aggregation
- Derived and persisted per device:
  - `lastSeenAt`, `lastBatteryPct`, `lastSignalPct`, `stale`, `healthStatus`

### Alert pipeline
- Rules (`TelemetryAlertRule`) evaluate normalized values only
- Event output (`TelemetryAlertEvent`) drives optional auto work-order creation

---

## External API Expectations (for future provider)

A future HTTP provider implementation should translate external payloads into the adapter records above.

Required behavior:
1. Handle auth/token lifecycle internally to adapter.
2. Convert all timestamps to ISO UTC.
3. Normalize metric values to numeric `Record<string, number>`.
4. Map device IDs to stable external IDs.
5. Preserve unmapped provider fields under `raw` for traceability.

Suggested extension points:
- Pagination / since-cursor support in `pullStationTelemetry()`.
- Provider-side delta mode support.
- Backoff + retry strategy with circuit-breaker.
- Health endpoint for provider connectivity.

---

## Swap Procedure (minimal churn path)

1. Add new class implementing `EquipmentProviderAdapter`.
2. Register it in `EquipmentProviderRegistry`.
3. Keep output normalized to the contract structures.
4. Trigger ingestion using `providerKey` at `/telemetry/ingest`.

No business-rule changes are required in telemetry alerting/work-order automation if adapter contract is respected.
