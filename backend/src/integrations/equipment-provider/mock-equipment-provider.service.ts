import { Injectable } from '@nestjs/common';
import {
  EquipmentProviderAdapter,
  ProviderConnectionHealth,
  ProviderDeviceMetadataRecord,
  ProviderPaginatedResult,
  ProviderPaginationInput,
  ProviderTelemetryStationRecord,
} from './equipment-provider.types';

@Injectable()
export class MockEquipmentProviderService implements EquipmentProviderAdapter {
  readonly key = 'mock-local';
  readonly kind = 'mock' as const;

  async healthCheck(): Promise<ProviderConnectionHealth> {
    return {
      ok: true,
      checkedAt: new Date().toISOString(),
      latencyMs: 3,
      detail: 'Mock provider available',
    };
  }

  async pullStationTelemetryPage(
    input: ProviderPaginationInput = {},
  ): Promise<ProviderPaginatedResult<ProviderTelemetryStationRecord>> {
    return this.slicePage(this.buildTelemetryPayload(), input, 'mock-telemetry');
  }

  async pullDeviceInventoryPage(
    input: ProviderPaginationInput = {},
  ): Promise<ProviderPaginatedResult<ProviderTelemetryStationRecord>> {
    return this.slicePage(this.buildTelemetryPayload(), input, 'mock-devices');
  }

  async pullMetadataPage(
    input: ProviderPaginationInput = {},
  ): Promise<ProviderPaginatedResult<ProviderDeviceMetadataRecord>> {
    const records = this.buildTelemetryPayload().map<ProviderDeviceMetadataRecord>((station) => ({
      stationExternalId: station.externalId,
      customerCode: station.customerCode,
      siteCode: station.siteCode,
      stationMetadata: {
        timezone: 'Europe/Lisbon',
        firmwareChannel: 'stable',
        ...station.metadata,
      },
      probes: station.probes.map((probe) => ({
        externalId: probe.externalId,
        metadata: {
          depthCm: probe.raw?.depthCm,
          calibrationDate: probe.raw?.calibrationDate,
          ...probe.metadata,
        },
      })),
      raw: station.raw,
    }));

    return this.slicePage(records, input, 'mock-metadata');
  }

  async pullStationTelemetry(): Promise<ProviderTelemetryStationRecord[]> {
    const all: ProviderTelemetryStationRecord[] = [];
    let cursor: string | undefined;

    for (;;) {
      const page = await this.pullStationTelemetryPage({ cursor, limit: 100 });
      all.push(...page.records);

      if (!page.meta.nextCursor) {
        break;
      }

      cursor = page.meta.nextCursor;
    }

    return all;
  }

  private slicePage<TRecord>(
    records: TRecord[],
    input: ProviderPaginationInput,
    requestIdPrefix: string,
  ): ProviderPaginatedResult<TRecord> {
    const offset = Number(input.cursor ?? '0');
    const limit = Math.max(1, Math.min(input.limit ?? 100, 200));
    const safeOffset = Number.isFinite(offset) && offset >= 0 ? Math.floor(offset) : 0;

    const pageRecords = records.slice(safeOffset, safeOffset + limit);
    const nextOffset = safeOffset + pageRecords.length;

    return {
      records: pageRecords,
      meta: {
        nextCursor: nextOffset < records.length ? String(nextOffset) : undefined,
        requestId: `${requestIdPrefix}-${Date.now()}`,
        rateLimit: {
          remaining: Math.max(0, 1000 - nextOffset),
          resetAt: new Date(Date.now() + 60_000).toISOString(),
        },
      },
    };
  }

  private buildTelemetryPayload(): ProviderTelemetryStationRecord[] {
    const now = Date.now();

    const stationAObservedAt = new Date(now - 4 * 60 * 1000).toISOString();
    const stationBObservedAt = new Date(now - 48 * 60 * 1000).toISOString();

    return [
      {
        externalId: 'station-north-01',
        name: 'North Pivot Station',
        observedAt: stationAObservedAt,
        batteryPct: 82,
        signalPct: 74,
        equipmentType: 'STATION',
        model: 'IRRI-ST-900',
        customerCode: 'CUST-AGRO-LIS-001',
        siteCode: 'NORTH-01',
        metrics: {
          pressureBar: 3.8,
          flowM3h: 11.2,
        },
        metadata: {
          firmwareVersion: '2.1.4',
        },
        probes: [
          {
            externalId: 'probe-north-01-a',
            name: 'North Soil Probe A',
            observedAt: stationAObservedAt,
            batteryPct: 63,
            signalPct: 66,
            equipmentType: 'SOIL_PROBE',
            model: 'SM-100',
            metrics: {
              moisturePct: 19.4,
              temperatureC: 17.8,
            },
            metadata: {
              depthCm: 30,
            },
            raw: {
              depthCm: 30,
              calibrationDate: '2026-02-15',
            },
          },
          {
            externalId: 'probe-north-01-b',
            name: 'North Soil Probe B',
            observedAt: stationAObservedAt,
            batteryPct: 58,
            signalPct: 62,
            equipmentType: 'SOIL_PROBE',
            model: 'SM-100',
            metrics: {
              moisturePct: 22.9,
              temperatureC: 17.2,
            },
            metadata: {
              depthCm: 60,
            },
            raw: {
              depthCm: 60,
              calibrationDate: '2026-02-15',
            },
          },
        ],
      },
      {
        externalId: 'station-south-02',
        name: 'South Drip Station',
        observedAt: stationBObservedAt,
        batteryPct: 14,
        signalPct: 21,
        equipmentType: 'STATION',
        model: 'IRRI-ST-700',
        customerCode: 'CUST-AGRO-LIS-001',
        siteCode: 'NORTH-01',
        metrics: {
          pressureBar: 2.1,
          flowM3h: 6.7,
        },
        metadata: {
          firmwareVersion: '1.8.9',
        },
        probes: [
          {
            externalId: 'probe-south-02-a',
            name: 'South Soil Probe A',
            observedAt: stationBObservedAt,
            batteryPct: 19,
            signalPct: 24,
            equipmentType: 'SOIL_PROBE',
            model: 'SM-90',
            metrics: {
              moisturePct: 7.1,
              temperatureC: 23.2,
            },
            metadata: {
              depthCm: 20,
            },
            raw: {
              depthCm: 20,
              calibrationDate: '2026-02-11',
            },
          },
        ],
      },
    ];
  }
}
