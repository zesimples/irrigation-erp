import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EquipmentSyncJobKind, TelemetryDeviceType } from '@prisma/client';
import {
  ProviderTelemetryProbeRecord,
  ProviderTelemetryStationRecord,
} from '../../integrations/equipment-provider/equipment-provider.types';
import {
  CanonicalStationBundle,
  CanonicalTelemetryDevice,
  MappingIssue,
  MappingResult,
} from './telemetry-integration.types';
import { clampPercentage } from './telemetry-reconciliation.utils';

@Injectable()
export class TelemetryCanonicalMapperService {
  private readonly maxClockSkewSeconds: number;

  constructor(configService: ConfigService) {
    this.maxClockSkewSeconds = configService.get<number>('EQUIPMENT_PROVIDER_MAX_CLOCK_SKEW_SECONDS', 300);
  }

  mapStationRecord(
    providerKey: string,
    streamKind: EquipmentSyncJobKind,
    record: ProviderTelemetryStationRecord,
    now = new Date(),
  ): MappingResult {
    const issues: MappingIssue[] = [];

    const station = this.mapDevice({
      providerKey,
      streamKind,
      deviceType: TelemetryDeviceType.STATION,
      externalId: record.externalId,
      parentExternalId: undefined,
      name: record.name,
      observedAtRaw: record.observedAt,
      batteryPct: record.batteryPct,
      signalPct: record.signalPct,
      equipmentType: record.equipmentType,
      model: record.model,
      customerCode: record.customerCode,
      siteCode: record.siteCode,
      metrics: record.metrics ?? {},
      metadata: record.metadata,
      rawPayload: record.raw ?? (record as unknown as Record<string, unknown>),
      now,
    });

    if (!station.device) {
      return {
        issues: [...issues, ...station.issues],
      };
    }

    const probes: CanonicalTelemetryDevice[] = [];
    for (const probe of record.probes ?? []) {
      const mappedProbe = this.mapProbe(providerKey, streamKind, record, probe, now);
      issues.push(...mappedProbe.issues);
      if (mappedProbe.device) {
        probes.push(mappedProbe.device);
      }
    }

    const bundle: CanonicalStationBundle = {
      station: station.device,
      probes,
    };

    return {
      bundle,
      issues: [...station.issues, ...issues],
    };
  }

  private mapProbe(
    providerKey: string,
    streamKind: EquipmentSyncJobKind,
    station: ProviderTelemetryStationRecord,
    probe: ProviderTelemetryProbeRecord,
    now: Date,
  ) {
    return this.mapDevice({
      providerKey,
      streamKind,
      deviceType: TelemetryDeviceType.PROBE,
      externalId: probe.externalId,
      parentExternalId: station.externalId,
      name: probe.name,
      observedAtRaw: probe.observedAt,
      batteryPct: probe.batteryPct,
      signalPct: probe.signalPct,
      equipmentType: probe.equipmentType,
      model: probe.model,
      customerCode: station.customerCode,
      siteCode: station.siteCode,
      metrics: probe.metrics,
      metadata: probe.metadata,
      rawPayload: probe.raw ?? (probe as unknown as Record<string, unknown>),
      now,
    });
  }

  private mapDevice(input: {
    providerKey: string;
    streamKind: EquipmentSyncJobKind;
    deviceType: TelemetryDeviceType;
    externalId: string;
    parentExternalId?: string;
    name?: string;
    observedAtRaw: string;
    batteryPct?: number;
    signalPct?: number;
    equipmentType?: string;
    model?: string;
    customerCode?: string;
    siteCode?: string;
    metrics: Record<string, number>;
    metadata?: Record<string, unknown>;
    rawPayload: Record<string, unknown>;
    now: Date;
  }): { device?: CanonicalTelemetryDevice; issues: MappingIssue[] } {
    const issues: MappingIssue[] = [];

    if (!input.externalId || input.externalId.trim().length === 0) {
      issues.push(
        this.issue(input.streamKind, 'INVALID_EXTERNAL_ID', 'Device externalId is required', {
          rawPayload: input.rawPayload,
        }),
      );
      return { issues };
    }

    const observedAt = new Date(input.observedAtRaw);
    if (Number.isNaN(observedAt.getTime())) {
      issues.push(
        this.issue(input.streamKind, 'INVALID_TIMESTAMP', 'observedAt is not a valid ISO timestamp', {
          dedupeKey: `${input.providerKey}:${input.externalId}`,
          rawPayload: input.rawPayload,
        }),
      );
      return { issues };
    }

    let normalizedObservedAt = observedAt;
    const clockSkewSeconds = Math.round((observedAt.getTime() - input.now.getTime()) / 1000);

    if (clockSkewSeconds > this.maxClockSkewSeconds) {
      issues.push(
        this.issue(
          input.streamKind,
          'CLOCK_SKEW_EXCEEDED',
          `Clock skew ${clockSkewSeconds}s is above limit ${this.maxClockSkewSeconds}s`,
          {
            dedupeKey: `${input.providerKey}:${input.externalId}:${observedAt.toISOString()}`,
            observedAt,
            rawPayload: input.rawPayload,
          },
        ),
      );

      return { issues };
    }

    if (clockSkewSeconds > 0) {
      normalizedObservedAt = input.now;
      issues.push(
        this.issue(
          input.streamKind,
          'CLOCK_SKEW_CLAMPED',
          `Clock skew ${clockSkewSeconds}s clamped to current time`,
          {
            dedupeKey: `${input.providerKey}:${input.externalId}:${observedAt.toISOString()}`,
            observedAt,
            rawPayload: input.rawPayload,
          },
        ),
      );
    }

    const normalizedMetrics: Record<string, number> = {};
    for (const [metricKey, metricValue] of Object.entries(input.metrics ?? {})) {
      if (typeof metricValue === 'number' && Number.isFinite(metricValue)) {
        normalizedMetrics[metricKey] = metricValue;
        continue;
      }

      issues.push(
        this.issue(
          input.streamKind,
          'INVALID_METRIC_VALUE',
          `Metric '${metricKey}' is not a finite number`,
          {
            dedupeKey: `${input.providerKey}:${input.externalId}:${observedAt.toISOString()}:${metricKey}`,
            observedAt,
            rawPayload: input.rawPayload,
          },
        ),
      );
    }

    const dedupeKey = `${input.providerKey}:${input.externalId}:${normalizedObservedAt.toISOString()}`;

    return {
      issues,
      device: {
        providerKey: input.providerKey,
        externalId: input.externalId,
        name: input.name,
        deviceType: input.deviceType,
        equipmentType: input.equipmentType,
        model: input.model,
        customerCode: input.customerCode,
        siteCode: input.siteCode,
        metadata: input.metadata,
        parentExternalId: input.parentExternalId,
        sample: {
          observedAt: normalizedObservedAt,
          batteryPct: clampPercentage(input.batteryPct),
          signalPct: clampPercentage(input.signalPct),
          metrics: normalizedMetrics,
          rawPayload: input.rawPayload,
          dedupeKey,
          sourceDedupeKey: dedupeKey,
          clockSkewSeconds,
        },
      },
    };
  }

  private issue(
    streamKind: EquipmentSyncJobKind,
    reasonCode: string,
    reasonMessage: string,
    details: {
      dedupeKey?: string;
      observedAt?: Date;
      rawPayload: Record<string, unknown>;
    },
  ): MappingIssue {
    return {
      streamKind,
      reasonCode,
      reasonMessage,
      dedupeKey: details.dedupeKey,
      observedAt: details.observedAt,
      rawPayload: details.rawPayload,
    };
  }
}
