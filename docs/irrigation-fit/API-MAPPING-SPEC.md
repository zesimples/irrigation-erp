# API Mapping Spec — Irrigation Plug-in v2

Date: 2026-03-27

## Purpose

Define strict mapping and reconciliation rules from provider payloads (stations/probes) into canonical ERP telemetry/device entities.

---

## Canonical Entity Model

### Canonical Device
- `providerKey`
- `externalId`
- `deviceType` (`STATION` | `PROBE`)
- `name`
- `equipmentType`
- `model`
- `customerCode`
- `siteCode`
- `parentExternalId` (for probes)
- `metadata`

### Canonical Sample
- `observedAt` (Date)
- `batteryPct` (clamped to 0..100)
- `signalPct` (clamped to 0..100)
- `metrics` (strict finite numeric values)
- `rawPayload`
- `sourceDedupeKey`
- `clockSkewSeconds`

### Dedupe Key
- `sourceDedupeKey = providerKey:externalId:observedAtISO`
- persisted `sampleKey` (sha256) uses:
  - providerKey
  - externalId
  - observedAt ISO
  - stable sorted JSON metrics

This supports idempotent upserts across retries/pagination overlaps.

---

## Validation Rules

Hard-fail (quarantine + reject ingest for record):
- empty externalId
- invalid timestamp
- clock skew above `EQUIPMENT_PROVIDER_MAX_CLOCK_SKEW_SECONDS`

Soft issues (quarantine + continue ingest):
- positive clock skew within threshold (clamped to now)
- non-finite metric values (metric dropped)
- metadata rows without `stationExternalId`

Reason codes:
- `INVALID_EXTERNAL_ID`
- `INVALID_TIMESTAMP`
- `CLOCK_SKEW_EXCEEDED`
- `CLOCK_SKEW_CLAMPED`
- `INVALID_METRIC_VALUE`
- `INVALID_METADATA_RECORD`
- `DUPLICATE_SAMPLE_CONFLICT`

---

## Reconciliation Strategy

### Device upsert
Unique key: `(providerKey, externalId)`

For each canonical record:
- upsert device identity/context/metadata
- update last seen battery/signal and health
- maintain probe parent linkage via station internal device id

### Sample upsert
Unique key: `sampleKey`

Flow:
1. compute deterministic `sampleKey`
2. if absent => create sample
3. if present with same metrics => dedupe skip
4. if present with different metrics => quarantine `DUPLICATE_SAMPLE_CONFLICT`

### Context mapping
- `customerCode` -> `Customer.code`
- `siteCode` + customer -> `CustomerSite(customerId, siteCode)`

If mapping fails, ingest continues with nullable customer/site context.

---

## Metadata Reconciliation

Metadata sync stream updates `TelemetryDevice.metadata` for:
- station external ids
- probe external ids in nested metadata records

Merged shape keeps prior metadata and adds/overrides new fields; raw provider metadata is retained under `providerRaw`.

---

## Data Quality Surface

Quarantine persisted in `EquipmentDataQuarantine` with run link (`runId`) and resolver metadata.

Quality endpoint aggregates:
- unresolved quarantine count
- recent issue volume (24h)
- by reason code
- by provider
- duplicate conflict count (24h)
