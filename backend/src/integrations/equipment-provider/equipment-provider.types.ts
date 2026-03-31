export interface ProviderTelemetryProbeRecord {
  externalId: string;
  name: string;
  observedAt: string;
  batteryPct?: number;
  signalPct?: number;
  equipmentType?: string;
  model?: string;
  metrics: Record<string, number>;
  metadata?: Record<string, unknown>;
  raw?: Record<string, unknown>;
}

export interface ProviderTelemetryStationRecord {
  externalId: string;
  name: string;
  observedAt: string;
  batteryPct?: number;
  signalPct?: number;
  equipmentType?: string;
  model?: string;
  customerCode?: string;
  siteCode?: string;
  metrics?: Record<string, number>;
  probes: ProviderTelemetryProbeRecord[];
  metadata?: Record<string, unknown>;
  raw?: Record<string, unknown>;
}

export interface ProviderDeviceMetadataRecord {
  stationExternalId: string;
  customerCode?: string;
  siteCode?: string;
  stationMetadata?: Record<string, unknown>;
  probes?: Array<{
    externalId: string;
    metadata?: Record<string, unknown>;
  }>;
  raw?: Record<string, unknown>;
}

export interface ProviderPaginationInput {
  cursor?: string;
  limit?: number;
  since?: string;
}

export interface ProviderRateLimitMeta {
  remaining?: number;
  resetAt?: string;
  retryAfterMs?: number;
}

export interface ProviderPageMeta {
  nextCursor?: string;
  requestId?: string;
  rateLimit?: ProviderRateLimitMeta;
}

export interface ProviderPaginatedResult<TRecord> {
  records: TRecord[];
  meta: ProviderPageMeta;
}

export interface ProviderConnectionHealth {
  ok: boolean;
  checkedAt: string;
  latencyMs: number;
  detail?: string;
}

export interface EquipmentProviderAdapter {
  readonly key: string;
  readonly kind: 'mock' | 'http';
  healthCheck(): Promise<ProviderConnectionHealth>;
  pullStationTelemetryPage(
    input?: ProviderPaginationInput,
  ): Promise<ProviderPaginatedResult<ProviderTelemetryStationRecord>>;
  pullDeviceInventoryPage(
    input?: ProviderPaginationInput,
  ): Promise<ProviderPaginatedResult<ProviderTelemetryStationRecord>>;
  pullMetadataPage(
    input?: ProviderPaginationInput,
  ): Promise<ProviderPaginatedResult<ProviderDeviceMetadataRecord>>;
  pullStationTelemetry(): Promise<ProviderTelemetryStationRecord[]>;
}
