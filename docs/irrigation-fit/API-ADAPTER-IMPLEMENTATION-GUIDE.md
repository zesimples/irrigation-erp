# API Adapter Implementation Guide — Plug-in v2

Date: 2026-03-27

## Goal

Provide a production-oriented adapter contract and reference implementation for future real equipment APIs while preserving mock fallback.

---

## Implemented Boundary

Backend path:
- `irrigation_erp_backend/src/integrations/equipment-provider/`

Core files:
- `equipment-provider.types.ts`
- `mock-equipment-provider.service.ts`
- `real-equipment-provider.service.ts`
- `provider-http-client.service.ts`
- `equipment-provider.registry.ts`

---

## Contract

`EquipmentProviderAdapter` now supports:
- `healthCheck()`
- paginated pulls:
  - `pullDeviceInventoryPage()`
  - `pullStationTelemetryPage()`
  - `pullMetadataPage()`
- compatibility aggregate call:
  - `pullStationTelemetry()`

Page contract:
- `records[]`
- `meta.nextCursor`
- `meta.requestId`
- `meta.rateLimit`

---

## Provider Selection

Configuration:
- `EQUIPMENT_PROVIDER_ACTIVE` (`mock-local` | `real-http`)

Registry:
- keeps both providers registered
- resolves active provider from config
- exposes provider list with active marker

---

## Real HTTP Client Features

`ProviderHttpClientService` includes:
- bearer auth header support
- timeout guard (`AbortController`)
- retry policy for `429` and `5xx`
- exponential backoff + jitter
- `Retry-After` handling
- outbound observability hooks:
  - request count by provider/operation/status/retry
  - latency summary

---

## Real Provider Skeleton

`RealEquipmentProviderService`:
- reads base URL + endpoint paths from config
- reads token from `SecretsService` (`EQUIPMENT_PROVIDER_REAL_TOKEN_SECRET_NAME`)
- validates timestamps and normalizes metric payloads
- maps external station/probe payloads to contract model

Expected envelope shape (reference):
- `{ data: [...], nextCursor?: string, requestId?: string }`

---

## Required Secrets / Config

Key vars:
- `EQUIPMENT_PROVIDER_REAL_BASE_URL`
- `EQUIPMENT_PROVIDER_REAL_TOKEN_SECRET_NAME`
- `EQUIPMENT_PROVIDER_REAL_TELEMETRY_PATH`
- `EQUIPMENT_PROVIDER_REAL_DEVICES_PATH`
- `EQUIPMENT_PROVIDER_REAL_METADATA_PATH`
- `EQUIPMENT_PROVIDER_REAL_HEALTH_PATH`
- `EQUIPMENT_PROVIDER_HTTP_TIMEOUT_MS`
- `EQUIPMENT_PROVIDER_MAX_RETRIES`
- `EQUIPMENT_PROVIDER_RETRY_BASE_MS`

Secret value expected (via env/file provider):
- `EQUIPMENT_PROVIDER_REAL_API_TOKEN` (or configured secret name)

---

## How to integrate a new real API quickly

1. Keep adapter contract unchanged.
2. Adjust payload mapping in `RealEquipmentProviderService` only.
3. Keep all business logic in telemetry reconciliation/sync untouched.
4. Validate with:
   - provider health endpoint
   - manual sync endpoint (`POST /telemetry/integration/sync`)
   - quarantine/quality dashboards
