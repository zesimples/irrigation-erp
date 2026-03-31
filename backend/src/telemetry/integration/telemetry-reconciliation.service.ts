import { Injectable } from '@nestjs/common';
import {
  DeviceHealthStatus,
  EquipmentSyncJobKind,
  Prisma,
  TelemetryDeviceType,
} from '@prisma/client';
import {
  ProviderDeviceMetadataRecord,
  ProviderTelemetryStationRecord,
} from '../../integrations/equipment-provider/equipment-provider.types';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CanonicalStationBundle,
  MappingIssue,
  ReconcileStats,
} from './telemetry-integration.types';
import { buildSampleKey, stableJsonStringify } from './telemetry-reconciliation.utils';

@Injectable()
export class TelemetryReconciliationService {
  constructor(private readonly prisma: PrismaService) {}

  async reconcileStationBundle(
    streamKind: EquipmentSyncJobKind,
    bundle: CanonicalStationBundle,
    runId?: string,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<ReconcileStats> {
    const stats: ReconcileStats = {
      devicesCreated: 0,
      devicesUpdated: 0,
      samplesInserted: 0,
      samplesDeduplicated: 0,
      conflicts: [],
    };

    const context = await this.resolveCustomerSiteContext(
      bundle.station.customerCode,
      bundle.station.siteCode,
      tx,
    );

    const stationOutcome = await this.upsertDeviceAndSample(
      streamKind,
      bundle.station,
      runId,
      {
        customerId: context.customerId,
        siteId: context.siteId,
      },
      tx,
    );

    stats.devicesCreated += stationOutcome.deviceCreated ? 1 : 0;
    stats.devicesUpdated += stationOutcome.deviceCreated ? 0 : 1;
    stats.samplesInserted += stationOutcome.sampleInserted ? 1 : 0;
    stats.samplesDeduplicated += stationOutcome.sampleInserted ? 0 : 1;
    stats.conflicts.push(...stationOutcome.conflicts);

    for (const probe of bundle.probes) {
      const probeOutcome = await this.upsertDeviceAndSample(
        streamKind,
        probe,
        runId,
        {
          customerId: context.customerId,
          siteId: context.siteId,
          parentDeviceId: stationOutcome.device.id,
        },
        tx,
      );

      stats.devicesCreated += probeOutcome.deviceCreated ? 1 : 0;
      stats.devicesUpdated += probeOutcome.deviceCreated ? 0 : 1;
      stats.samplesInserted += probeOutcome.sampleInserted ? 1 : 0;
      stats.samplesDeduplicated += probeOutcome.sampleInserted ? 0 : 1;
      stats.conflicts.push(...probeOutcome.conflicts);
    }

    return stats;
  }

  async reconcileLegacyStationRecord(
    streamKind: EquipmentSyncJobKind,
    providerKey: string,
    station: ProviderTelemetryStationRecord,
    runId?: string,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<ReconcileStats> {
    const sampleObservedAt = new Date(station.observedAt);
    const stationBundle: CanonicalStationBundle = {
      station: {
        providerKey,
        externalId: station.externalId,
        name: station.name,
        deviceType: TelemetryDeviceType.STATION,
        equipmentType: station.equipmentType,
        model: station.model,
        customerCode: station.customerCode,
        siteCode: station.siteCode,
        metadata: station.metadata,
        sample: {
          observedAt: sampleObservedAt,
          batteryPct: station.batteryPct,
          signalPct: station.signalPct,
          metrics: station.metrics ?? {},
          rawPayload: station.raw,
          dedupeKey: `${providerKey}:${station.externalId}:${sampleObservedAt.toISOString()}`,
          sourceDedupeKey: `${providerKey}:${station.externalId}:${sampleObservedAt.toISOString()}`,
          clockSkewSeconds: 0,
        },
      },
      probes: (station.probes ?? []).map((probe) => {
        const probeObservedAt = new Date(probe.observedAt);
        return {
          providerKey,
          externalId: probe.externalId,
          name: probe.name,
          deviceType: TelemetryDeviceType.PROBE,
          equipmentType: probe.equipmentType,
          model: probe.model,
          customerCode: station.customerCode,
          siteCode: station.siteCode,
          parentExternalId: station.externalId,
          metadata: probe.metadata,
          sample: {
            observedAt: probeObservedAt,
            batteryPct: probe.batteryPct,
            signalPct: probe.signalPct,
            metrics: probe.metrics,
            rawPayload: probe.raw,
            dedupeKey: `${providerKey}:${probe.externalId}:${probeObservedAt.toISOString()}`,
            sourceDedupeKey: `${providerKey}:${probe.externalId}:${probeObservedAt.toISOString()}`,
            clockSkewSeconds: 0,
          },
        };
      }),
    };

    return this.reconcileStationBundle(streamKind, stationBundle, runId, tx);
  }

  async applyMetadataBatch(
    providerKey: string,
    records: ProviderDeviceMetadataRecord[],
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    let updated = 0;

    for (const record of records) {
      const station = await tx.telemetryDevice.findUnique({
        where: {
          providerKey_externalId: {
            providerKey,
            externalId: record.stationExternalId,
          },
        },
      });

      if (station) {
        await tx.telemetryDevice.update({
          where: { id: station.id },
          data: {
            metadata: this.mergeMetadata(station.metadata, record.stationMetadata, record.raw),
          },
        });
        updated += 1;
      }

      for (const probe of record.probes ?? []) {
        const foundProbe = await tx.telemetryDevice.findUnique({
          where: {
            providerKey_externalId: {
              providerKey,
              externalId: probe.externalId,
            },
          },
        });

        if (!foundProbe) {
          continue;
        }

        await tx.telemetryDevice.update({
          where: { id: foundProbe.id },
          data: {
            metadata: this.mergeMetadata(foundProbe.metadata, probe.metadata, record.raw),
          },
        });

        updated += 1;
      }
    }

    return updated;
  }

  private mergeMetadata(
    current: Prisma.JsonValue | null,
    metadata?: Record<string, unknown>,
    raw?: Record<string, unknown>,
  ): Prisma.InputJsonValue {
    const normalizedCurrent =
      current && typeof current === 'object' && !Array.isArray(current)
        ? (current as Record<string, unknown>)
        : {};

    return {
      ...normalizedCurrent,
      ...(metadata ?? {}),
      providerRaw: raw,
    } as Prisma.InputJsonValue;
  }

  private async upsertDeviceAndSample(
    streamKind: EquipmentSyncJobKind,
    canonical: CanonicalStationBundle['station'],
    runId: string | undefined,
    context: {
      customerId?: string;
      siteId?: string;
      parentDeviceId?: string;
    },
    tx: Prisma.TransactionClient | PrismaService,
  ) {
    const existing = await tx.telemetryDevice.findUnique({
      where: {
        providerKey_externalId: {
          providerKey: canonical.providerKey,
          externalId: canonical.externalId,
        },
      },
    });

    const stale = this.isStale(canonical.sample.observedAt, 30);
    const healthStatus = this.calculateHealthStatus(
      canonical.sample.observedAt,
      canonical.sample.batteryPct,
      canonical.sample.signalPct,
    );

    const device = existing
      ? await tx.telemetryDevice.update({
          where: { id: existing.id },
          data: {
            name: canonical.name,
            deviceType: canonical.deviceType,
            equipmentType: canonical.equipmentType,
            model: canonical.model,
            customerId: context.customerId,
            siteId: context.siteId,
            parentDeviceId: context.parentDeviceId,
            metadata: canonical.metadata as Prisma.InputJsonValue | undefined,
            lastSeenAt: canonical.sample.observedAt,
            lastBatteryPct: canonical.sample.batteryPct,
            lastSignalPct: canonical.sample.signalPct,
            stale,
            healthStatus,
          },
        })
      : await tx.telemetryDevice.create({
          data: {
            providerKey: canonical.providerKey,
            externalId: canonical.externalId,
            name: canonical.name,
            deviceType: canonical.deviceType,
            equipmentType: canonical.equipmentType,
            model: canonical.model,
            customerId: context.customerId,
            siteId: context.siteId,
            parentDeviceId: context.parentDeviceId,
            metadata: canonical.metadata as Prisma.InputJsonValue | undefined,
            lastSeenAt: canonical.sample.observedAt,
            lastBatteryPct: canonical.sample.batteryPct,
            lastSignalPct: canonical.sample.signalPct,
            stale,
            healthStatus,
          },
        });

    const sampleKey = buildSampleKey({
      providerKey: canonical.providerKey,
      externalId: canonical.externalId,
      observedAt: canonical.sample.observedAt,
      metrics: canonical.sample.metrics,
    });

    const existingSample = await tx.telemetrySample.findUnique({
      where: { sampleKey },
      select: {
        id: true,
        metrics: true,
      },
    });

    const conflicts: MappingIssue[] = [];

    if (!existingSample) {
      await tx.telemetrySample.create({
        data: {
          deviceId: device.id,
          observedAt: canonical.sample.observedAt,
          batteryPct: canonical.sample.batteryPct,
          signalPct: canonical.sample.signalPct,
          metrics: canonical.sample.metrics as Prisma.InputJsonValue,
          rawPayload: canonical.sample.rawPayload as Prisma.InputJsonValue | undefined,
          sampleKey,
          sourceDedupeKey: canonical.sample.sourceDedupeKey,
          sourceRunId: runId,
        },
      });

      return {
        device,
        deviceCreated: !existing,
        sampleInserted: true,
        conflicts,
      };
    }

    const existingMetrics = stableJsonStringify(existingSample.metrics);
    const incomingMetrics = stableJsonStringify(canonical.sample.metrics);

    if (existingMetrics !== incomingMetrics) {
      conflicts.push({
        streamKind,
        reasonCode: 'DUPLICATE_SAMPLE_CONFLICT',
        reasonMessage: `Incoming dedupe key collides with existing sample ${existingSample.id}`,
        dedupeKey: canonical.sample.dedupeKey,
        observedAt: canonical.sample.observedAt,
        rawPayload: canonical.sample.rawPayload ?? {},
      });
    }

    return {
      device,
      deviceCreated: !existing,
      sampleInserted: false,
      conflicts,
    };
  }

  private calculateHealthStatus(
    observedAt: Date,
    batteryPct?: number,
    signalPct?: number,
  ): DeviceHealthStatus {
    if (this.isStale(observedAt, 30)) {
      return DeviceHealthStatus.STALE;
    }

    if ((batteryPct ?? 100) <= 20 || (signalPct ?? 100) <= 20) {
      return DeviceHealthStatus.CRITICAL;
    }

    if ((batteryPct ?? 100) <= 35 || (signalPct ?? 100) <= 35) {
      return DeviceHealthStatus.WARNING;
    }

    return DeviceHealthStatus.HEALTHY;
  }

  private isStale(observedAt: Date, staleMinutes: number) {
    const threshold = Date.now() - staleMinutes * 60 * 1000;
    return observedAt.getTime() < threshold;
  }

  private async resolveCustomerSiteContext(
    customerCode?: string,
    siteCode?: string,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    if (!customerCode) {
      return {
        customerId: undefined,
        siteId: undefined,
      };
    }

    const customer = await tx.customer.findUnique({ where: { code: customerCode } });
    if (!customer) {
      return {
        customerId: undefined,
        siteId: undefined,
      };
    }

    if (!siteCode) {
      return {
        customerId: customer.id,
        siteId: undefined,
      };
    }

    const site = await tx.customerSite.findUnique({
      where: {
        customerId_siteCode: {
          customerId: customer.id,
          siteCode,
        },
      },
    });

    return {
      customerId: customer.id,
      siteId: site?.id,
    };
  }
}
