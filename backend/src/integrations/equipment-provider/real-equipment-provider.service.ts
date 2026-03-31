import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SecretsService } from '../../secrets/secrets.service';
import { ProviderHttpClientService } from './provider-http-client.service';
import {
  EquipmentProviderAdapter,
  ProviderConnectionHealth,
  ProviderDeviceMetadataRecord,
  ProviderPaginatedResult,
  ProviderPaginationInput,
  ProviderTelemetryProbeRecord,
  ProviderTelemetryStationRecord,
} from './equipment-provider.types';

interface ProviderEnvelope<TRecord> {
  data: TRecord[];
  nextCursor?: string;
  requestId?: string;
}

interface ProviderStationPayload {
  id: string;
  name?: string;
  observedAt: string;
  batteryPct?: number;
  signalPct?: number;
  equipmentType?: string;
  model?: string;
  customerCode?: string;
  siteCode?: string;
  metrics?: Record<string, unknown>;
  probes?: ProviderProbePayload[];
  metadata?: Record<string, unknown>;
  raw?: Record<string, unknown>;
}

interface ProviderProbePayload {
  id: string;
  name?: string;
  observedAt: string;
  batteryPct?: number;
  signalPct?: number;
  equipmentType?: string;
  model?: string;
  metrics?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  raw?: Record<string, unknown>;
}

interface ProviderMetadataPayload {
  stationId: string;
  customerCode?: string;
  siteCode?: string;
  stationMetadata?: Record<string, unknown>;
  probes?: Array<{
    id: string;
    metadata?: Record<string, unknown>;
  }>;
  raw?: Record<string, unknown>;
}

@Injectable()
export class RealEquipmentProviderService implements EquipmentProviderAdapter {
  readonly key = 'real-http';
  readonly kind = 'http' as const;

  private readonly baseUrl: string;
  private readonly telemetryPath: string;
  private readonly devicesPath: string;
  private readonly metadataPath: string;
  private readonly healthPath: string;
  private readonly defaultPageSize: number;
  private readonly tokenSecretName: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly secretsService: SecretsService,
    private readonly httpClient: ProviderHttpClientService,
  ) {
    this.baseUrl = this.configService.get<string>('EQUIPMENT_PROVIDER_REAL_BASE_URL', '');
    this.telemetryPath = this.configService.get<string>(
      'EQUIPMENT_PROVIDER_REAL_TELEMETRY_PATH',
      '/v1/stations/telemetry',
    );
    this.devicesPath = this.configService.get<string>(
      'EQUIPMENT_PROVIDER_REAL_DEVICES_PATH',
      '/v1/stations',
    );
    this.metadataPath = this.configService.get<string>(
      'EQUIPMENT_PROVIDER_REAL_METADATA_PATH',
      '/v1/stations/metadata',
    );
    this.healthPath = this.configService.get<string>('EQUIPMENT_PROVIDER_REAL_HEALTH_PATH', '/health');
    this.defaultPageSize = this.configService.get<number>('EQUIPMENT_PROVIDER_MAX_PAGE_SIZE', 200);
    this.tokenSecretName = this.configService.get<string>(
      'EQUIPMENT_PROVIDER_REAL_TOKEN_SECRET_NAME',
      'EQUIPMENT_PROVIDER_REAL_API_TOKEN',
    );
  }

  async healthCheck(): Promise<ProviderConnectionHealth> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        checkedAt: new Date().toISOString(),
        latencyMs: 0,
        detail: 'EQUIPMENT_PROVIDER_REAL_BASE_URL is not configured',
      };
    }

    const startedAt = Date.now();
    try {
      await this.httpClient.requestJson<Record<string, unknown>>({
        providerKey: this.key,
        operation: 'health_check',
        baseUrl: this.baseUrl,
        path: this.healthPath,
        token: this.resolveToken(),
      });

      return {
        ok: true,
        checkedAt: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      return {
        ok: false,
        checkedAt: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
        detail: error instanceof Error ? error.message : 'Unknown provider health error',
      };
    }
  }

  async pullStationTelemetryPage(
    input: ProviderPaginationInput = {},
  ): Promise<ProviderPaginatedResult<ProviderTelemetryStationRecord>> {
    this.assertConfigured();

    const response = await this.httpClient.requestJson<ProviderEnvelope<ProviderStationPayload>>({
      providerKey: this.key,
      operation: 'pull_station_telemetry_page',
      baseUrl: this.baseUrl,
      path: this.telemetryPath,
      query: {
        cursor: input.cursor,
        limit: input.limit ?? this.defaultPageSize,
        since: input.since,
      },
      token: this.resolveToken(),
    });

    return {
      records: (response.payload.data ?? []).map((record) => this.mapStationPayload(record)),
      meta: {
        nextCursor: response.payload.nextCursor,
        requestId: response.payload.requestId ?? response.requestId,
        rateLimit: {
          remaining: response.rateLimitRemaining,
          resetAt: response.rateLimitResetAt,
        },
      },
    };
  }

  async pullDeviceInventoryPage(
    input: ProviderPaginationInput = {},
  ): Promise<ProviderPaginatedResult<ProviderTelemetryStationRecord>> {
    this.assertConfigured();

    const response = await this.httpClient.requestJson<ProviderEnvelope<ProviderStationPayload>>({
      providerKey: this.key,
      operation: 'pull_device_inventory_page',
      baseUrl: this.baseUrl,
      path: this.devicesPath,
      query: {
        cursor: input.cursor,
        limit: input.limit ?? this.defaultPageSize,
        since: input.since,
      },
      token: this.resolveToken(),
    });

    return {
      records: (response.payload.data ?? []).map((record) => this.mapStationPayload(record)),
      meta: {
        nextCursor: response.payload.nextCursor,
        requestId: response.payload.requestId ?? response.requestId,
        rateLimit: {
          remaining: response.rateLimitRemaining,
          resetAt: response.rateLimitResetAt,
        },
      },
    };
  }

  async pullMetadataPage(
    input: ProviderPaginationInput = {},
  ): Promise<ProviderPaginatedResult<ProviderDeviceMetadataRecord>> {
    this.assertConfigured();

    const response = await this.httpClient.requestJson<ProviderEnvelope<ProviderMetadataPayload>>({
      providerKey: this.key,
      operation: 'pull_metadata_page',
      baseUrl: this.baseUrl,
      path: this.metadataPath,
      query: {
        cursor: input.cursor,
        limit: input.limit ?? this.defaultPageSize,
        since: input.since,
      },
      token: this.resolveToken(),
    });

    return {
      records: (response.payload.data ?? []).map((record) => ({
        stationExternalId: String(record.stationId),
        customerCode: record.customerCode,
        siteCode: record.siteCode,
        stationMetadata: record.stationMetadata,
        probes: (record.probes ?? []).map((probe) => ({
          externalId: String(probe.id),
          metadata: probe.metadata,
        })),
        raw: record.raw,
      })),
      meta: {
        nextCursor: response.payload.nextCursor,
        requestId: response.payload.requestId ?? response.requestId,
        rateLimit: {
          remaining: response.rateLimitRemaining,
          resetAt: response.rateLimitResetAt,
        },
      },
    };
  }

  async pullStationTelemetry(): Promise<ProviderTelemetryStationRecord[]> {
    const all: ProviderTelemetryStationRecord[] = [];
    let cursor: string | undefined;

    for (;;) {
      const page = await this.pullStationTelemetryPage({ cursor });
      all.push(...page.records);

      if (!page.meta.nextCursor) {
        break;
      }

      cursor = page.meta.nextCursor;
    }

    return all;
  }

  private mapStationPayload(record: ProviderStationPayload): ProviderTelemetryStationRecord {
    const observedAt = this.toIso(record.observedAt, 'station.observedAt');

    return {
      externalId: String(record.id),
      name: record.name ?? String(record.id),
      observedAt,
      batteryPct: this.toOptionalInt(record.batteryPct),
      signalPct: this.toOptionalInt(record.signalPct),
      equipmentType: record.equipmentType,
      model: record.model,
      customerCode: record.customerCode,
      siteCode: record.siteCode,
      metrics: this.normalizeMetricObject(record.metrics ?? {}),
      probes: (record.probes ?? []).map((probe) => this.mapProbePayload(probe)),
      metadata: record.metadata,
      raw: record.raw,
    };
  }

  private mapProbePayload(record: ProviderProbePayload): ProviderTelemetryProbeRecord {
    return {
      externalId: String(record.id),
      name: record.name ?? String(record.id),
      observedAt: this.toIso(record.observedAt, 'probe.observedAt'),
      batteryPct: this.toOptionalInt(record.batteryPct),
      signalPct: this.toOptionalInt(record.signalPct),
      equipmentType: record.equipmentType,
      model: record.model,
      metrics: this.normalizeMetricObject(record.metrics ?? {}),
      metadata: record.metadata,
      raw: record.raw,
    };
  }

  private normalizeMetricObject(input: Record<string, unknown>): Record<string, number> {
    const metrics: Record<string, number> = {};

    for (const [key, value] of Object.entries(input)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        metrics[key] = value;
        continue;
      }

      if (typeof value === 'string') {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) {
          metrics[key] = numeric;
        }
      }
    }

    return metrics;
  }

  private resolveToken(): string {
    return this.secretsService.getRequiredSecret(this.tokenSecretName, { minLength: 8 });
  }

  private isConfigured() {
    return this.baseUrl.length > 0;
  }

  private assertConfigured() {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Real equipment provider is not configured (EQUIPMENT_PROVIDER_REAL_BASE_URL)',
      );
    }
  }

  private toOptionalInt(value?: number): number | undefined {
    if (value === undefined || value === null) {
      return undefined;
    }

    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      return undefined;
    }

    return Math.round(numeric);
  }

  private toIso(value: string, label: string): string {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid timestamp '${label}' from provider payload`);
    }

    return parsed.toISOString();
  }
}
