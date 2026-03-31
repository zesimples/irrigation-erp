import { Injectable } from '@nestjs/common';
import {
  DeviceHealthStatus,
  Prisma,
  TelemetryAlertEventType,
  TelemetryAlertSeverity,
  TelemetryAlertStatus,
  TelemetryDevice,
  TelemetryDeviceType,
  WorkOrderPriority,
  WorkOrderType,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { DocumentNumberService } from '../common/services/document-number.service';
import { EquipmentProviderRegistry } from '../integrations/equipment-provider/equipment-provider.registry';
import {
  ProviderTelemetryProbeRecord,
  ProviderTelemetryStationRecord,
} from '../integrations/equipment-provider/equipment-provider.types';
import { KpiSnapshotsService } from '../kpi-snapshots/kpi-snapshots.service';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertTelemetryAlertRuleDto } from './dto/upsert-telemetry-alert-rule.dto';
import { UpsertRetentionPolicyDto } from './dto/upsert-retention-policy.dto';

interface AlertSignal {
  eventType: TelemetryAlertEventType;
  severity: TelemetryAlertSeverity;
  triggered: boolean;
  message: string;
  metricKey?: string;
  metricValue?: number;
  previousMetricValue?: number;
}

@Injectable()
export class TelemetryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly documentNumberService: DocumentNumberService,
    private readonly equipmentProviderRegistry: EquipmentProviderRegistry,
    private readonly kpiSnapshotsService: KpiSnapshotsService,
  ) {}

  listProviders() {
    return this.equipmentProviderRegistry.list();
  }

  async ingestFromProvider(providerKey = 'mock-local', actorId: string) {
    const provider = this.equipmentProviderRegistry.get(providerKey);
    const stations = await provider.pullStationTelemetry();

    await this.prisma.telemetryRetentionPolicy.upsert({
      where: { providerKey },
      create: {
        providerKey,
        enabled: true,
        rawRetentionDays: 30,
        normalizedRetentionDays: 365,
      },
      update: {},
    });

    const summary = await this.prisma.$transaction(async (tx) => {
      let stationCount = 0;
      let probeCount = 0;
      let sampleCount = 0;

      for (const station of stations) {
        const context = await this.resolveCustomerSiteContext(
          station.customerCode,
          station.siteCode,
          tx,
        );

        const stationDevice = await this.ingestDeviceRecord(
          {
            providerKey,
            deviceType: TelemetryDeviceType.STATION,
            externalId: station.externalId,
            name: station.name,
            observedAt: station.observedAt,
            batteryPct: station.batteryPct,
            signalPct: station.signalPct,
            equipmentType: station.equipmentType,
            model: station.model,
            metrics: station.metrics ?? {},
            raw: station.raw,
            customerId: context.customerId,
            siteId: context.siteId,
          },
          tx,
        );

        stationCount += 1;
        sampleCount += 1;

        for (const probe of station.probes) {
          await this.ingestDeviceRecord(
            {
              providerKey,
              deviceType: TelemetryDeviceType.PROBE,
              externalId: probe.externalId,
              name: probe.name,
              observedAt: probe.observedAt,
              batteryPct: probe.batteryPct,
              signalPct: probe.signalPct,
              equipmentType: probe.equipmentType,
              model: probe.model,
              metrics: probe.metrics,
              raw: probe.raw,
              customerId: context.customerId,
              siteId: context.siteId,
              parentDeviceId: stationDevice.id,
            },
            tx,
          );

          probeCount += 1;
          sampleCount += 1;
        }
      }

      return {
        providerKey,
        stationCount,
        probeCount,
        sampleCount,
      };
    });

    await this.auditService.log({
      actorId,
      action: 'INGEST_TELEMETRY',
      entityName: 'TelemetryProvider',
      entityId: providerKey,
      afterData: summary,
    });

    await this.kpiSnapshotsService.refreshGlobal();
    await this.kpiSnapshotsService.refreshIrrigationMaterializedSnapshot();

    return summary;
  }

  async listDeviceHealth() {
    return this.prisma.telemetryDevice.findMany({
      include: {
        customer: {
          select: { id: true, code: true, legalName: true },
        },
        site: {
          select: { id: true, siteCode: true, siteName: true },
        },
        installedAsset: {
          select: { id: true, assetTag: true, warrantyUntil: true, status: true },
        },
      },
      orderBy: [{ stale: 'desc' }, { healthStatus: 'asc' }, { updatedAt: 'desc' }],
    });
  }

  async listAlertRules() {
    return this.prisma.telemetryAlertRule.findMany({
      include: {
        customer: {
          select: { id: true, code: true, legalName: true },
        },
        site: {
          select: { id: true, siteCode: true, siteName: true },
        },
      },
      orderBy: [{ enabled: 'desc' }, { code: 'asc' }],
    });
  }

  async upsertAlertRule(dto: UpsertTelemetryAlertRuleDto, actorId: string) {
    if (dto.customerId) {
      await this.prisma.customer.findUniqueOrThrow({ where: { id: dto.customerId } });
    }

    if (dto.siteId) {
      await this.prisma.customerSite.findUniqueOrThrow({ where: { id: dto.siteId } });
    }

    const saved = await this.prisma.telemetryAlertRule.upsert({
      where: { code: dto.code },
      create: {
        code: dto.code,
        name: dto.name,
        enabled: dto.enabled ?? true,
        equipmentType: dto.equipmentType,
        customerId: dto.customerId,
        siteId: dto.siteId,
        noDataTimeoutMinutes: dto.noDataTimeoutMinutes,
        batteryLowThreshold: dto.batteryLowThreshold,
        signalLowThreshold: dto.signalLowThreshold,
        sensorMetricKey: dto.sensorMetricKey,
        sensorMinValue: this.decimalOrUndefined(dto.sensorMinValue),
        sensorMaxValue: this.decimalOrUndefined(dto.sensorMaxValue),
        sensorDriftThreshold: this.decimalOrUndefined(dto.sensorDriftThreshold),
        priorityOverride: dto.priorityOverride,
      },
      update: {
        name: dto.name,
        enabled: dto.enabled ?? true,
        equipmentType: dto.equipmentType,
        customerId: dto.customerId,
        siteId: dto.siteId,
        noDataTimeoutMinutes: dto.noDataTimeoutMinutes,
        batteryLowThreshold: dto.batteryLowThreshold,
        signalLowThreshold: dto.signalLowThreshold,
        sensorMetricKey: dto.sensorMetricKey,
        sensorMinValue: this.decimalOrUndefined(dto.sensorMinValue),
        sensorMaxValue: this.decimalOrUndefined(dto.sensorMaxValue),
        sensorDriftThreshold: this.decimalOrUndefined(dto.sensorDriftThreshold),
        priorityOverride: dto.priorityOverride,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'UPSERT_TELEMETRY_ALERT_RULE',
      entityName: 'TelemetryAlertRule',
      entityId: saved.id,
      afterData: saved,
    });

    return saved;
  }

  async listAlertEvents(status?: TelemetryAlertStatus) {
    return this.prisma.telemetryAlertEvent.findMany({
      where: status ? { status } : undefined,
      include: {
        device: {
          select: {
            id: true,
            name: true,
            externalId: true,
            equipmentType: true,
            model: true,
            customer: { select: { id: true, code: true, legalName: true } },
            site: { select: { id: true, siteCode: true, siteName: true } },
          },
        },
        rule: true,
        triggeredWorkOrder: {
          select: {
            id: true,
            workOrderNumber: true,
            status: true,
            priority: true,
          },
        },
      },
      orderBy: [{ status: 'asc' }, { triggeredAt: 'desc' }],
    });
  }

  async evaluateRulesAndCreateWorkOrders(actorId: string) {
    await this.ensureDefaultRules();

    const rules = await this.prisma.telemetryAlertRule.findMany({ where: { enabled: true } });

    if (rules.length === 0) {
      return { evaluatedDevices: 0, openedEvents: 0, resolvedEvents: 0, autoCreatedWorkOrders: 0 };
    }

    const devices = await this.prisma.telemetryDevice.findMany({
      include: {
        samples: {
          orderBy: { observedAt: 'desc' },
          take: 2,
        },
      },
    });

    let openedEvents = 0;
    let resolvedEvents = 0;
    let autoCreatedWorkOrders = 0;

    for (const device of devices) {
      const latestSample = device.samples[0];
      const previousSample = device.samples[1];

      const matchingRules = rules.filter((rule) => this.ruleMatchesDevice(rule, device));

      for (const rule of matchingRules) {
        const signals = this.buildSignals(device, latestSample?.metrics, previousSample?.metrics, rule);

        for (const signal of signals) {
          const synced = await this.syncAlertEvent(device.id, rule.id, signal);
          if (!synced) {
            continue;
          }

          if (synced.action === 'OPENED' || synced.action === 'OPEN_EXISTING') {
            if (synced.action === 'OPENED') {
              openedEvents += 1;
            }

            if (!synced.event.triggeredWorkOrderId) {
              const workOrder = await this.autoCreateWorkOrderFromAlert(synced.event, rule, device, actorId);
              if (workOrder) {
                autoCreatedWorkOrders += 1;
              }
            }
          }

          if (synced.action === 'RESOLVED') {
            resolvedEvents += 1;
          }
        }
      }
    }

    await this.kpiSnapshotsService.refreshGlobal();
    await this.kpiSnapshotsService.refreshIrrigationMaterializedSnapshot();

    return {
      evaluatedDevices: devices.length,
      openedEvents,
      resolvedEvents,
      autoCreatedWorkOrders,
    };
  }

  async upsertRetentionPolicy(dto: UpsertRetentionPolicyDto, actorId: string) {
    const saved = await this.prisma.telemetryRetentionPolicy.upsert({
      where: { providerKey: dto.providerKey },
      create: {
        providerKey: dto.providerKey,
        enabled: dto.enabled ?? true,
        rawRetentionDays: dto.rawRetentionDays ?? 30,
        normalizedRetentionDays: dto.normalizedRetentionDays ?? 365,
      },
      update: {
        enabled: dto.enabled ?? true,
        rawRetentionDays: dto.rawRetentionDays ?? 30,
        normalizedRetentionDays: dto.normalizedRetentionDays ?? 365,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'UPSERT_TELEMETRY_RETENTION_POLICY',
      entityName: 'TelemetryRetentionPolicy',
      entityId: saved.id,
      afterData: saved,
    });

    return saved;
  }

  async applyRetentionPolicies(actorId: string) {
    const now = new Date();
    const policies = await this.prisma.telemetryRetentionPolicy.findMany({ where: { enabled: true } });

    let deletedSamples = 0;

    for (const policy of policies) {
      const sampleCutoff = new Date(now.getTime() - policy.normalizedRetentionDays * 24 * 60 * 60 * 1000);
      const deleted = await this.prisma.telemetrySample.deleteMany({
        where: {
          observedAt: { lt: sampleCutoff },
          device: {
            providerKey: policy.providerKey,
          },
        },
      });

      deletedSamples += deleted.count;
    }

    const result = {
      policyCount: policies.length,
      deletedSamples,
      executedAt: now.toISOString(),
    };

    await this.auditService.log({
      actorId,
      action: 'APPLY_TELEMETRY_RETENTION',
      entityName: 'TelemetryRetentionPolicy',
      entityId: 'GLOBAL',
      afterData: result,
    });

    return result;
  }

  private async ingestDeviceRecord(
    payload: {
      providerKey: string;
      deviceType: TelemetryDeviceType;
      externalId: string;
      name?: string;
      observedAt: string;
      batteryPct?: number;
      signalPct?: number;
      equipmentType?: string;
      model?: string;
      metrics: Record<string, number>;
      raw?: Record<string, unknown>;
      customerId?: string;
      siteId?: string;
      parentDeviceId?: string;
    },
    tx: Prisma.TransactionClient,
  ) {
    const observedAt = new Date(payload.observedAt);
    const stale = this.isStale(observedAt, 30);
    const healthStatus = this.calculateHealthStatus(observedAt, payload.batteryPct, payload.signalPct);

    const device = await tx.telemetryDevice.upsert({
      where: {
        providerKey_externalId: {
          providerKey: payload.providerKey,
          externalId: payload.externalId,
        },
      },
      create: {
        providerKey: payload.providerKey,
        externalId: payload.externalId,
        deviceType: payload.deviceType,
        name: payload.name,
        equipmentType: payload.equipmentType,
        model: payload.model,
        customerId: payload.customerId,
        siteId: payload.siteId,
        parentDeviceId: payload.parentDeviceId,
        lastSeenAt: observedAt,
        lastBatteryPct: payload.batteryPct,
        lastSignalPct: payload.signalPct,
        stale,
        healthStatus,
      },
      update: {
        name: payload.name,
        equipmentType: payload.equipmentType,
        model: payload.model,
        customerId: payload.customerId,
        siteId: payload.siteId,
        parentDeviceId: payload.parentDeviceId,
        lastSeenAt: observedAt,
        lastBatteryPct: payload.batteryPct,
        lastSignalPct: payload.signalPct,
        stale,
        healthStatus,
      },
    });

    await tx.telemetrySample.create({
      data: {
        deviceId: device.id,
        observedAt,
        batteryPct: payload.batteryPct,
        signalPct: payload.signalPct,
        metrics: payload.metrics as Prisma.InputJsonValue,
        rawPayload: payload.raw as Prisma.InputJsonValue | undefined,
      },
    });

    return device;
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

  private decimalOrUndefined(value?: number) {
    if (value === undefined || value === null || Number.isNaN(value)) {
      return undefined;
    }

    return new Prisma.Decimal(value);
  }

  private ruleMatchesDevice(
    rule: {
      equipmentType: string | null;
      customerId: string | null;
      siteId: string | null;
    },
    device: TelemetryDevice,
  ) {
    if (rule.equipmentType && rule.equipmentType !== device.equipmentType) {
      return false;
    }

    if (rule.customerId && rule.customerId !== device.customerId) {
      return false;
    }

    if (rule.siteId && rule.siteId !== device.siteId) {
      return false;
    }

    return true;
  }

  private buildSignals(
    device: TelemetryDevice,
    latestMetrics: Prisma.JsonValue | undefined,
    previousMetrics: Prisma.JsonValue | undefined,
    rule: {
      noDataTimeoutMinutes: number | null;
      batteryLowThreshold: number | null;
      signalLowThreshold: number | null;
      sensorMetricKey: string | null;
      sensorMinValue: Prisma.Decimal | null;
      sensorMaxValue: Prisma.Decimal | null;
      sensorDriftThreshold: Prisma.Decimal | null;
    },
  ): AlertSignal[] {
    const now = Date.now();
    const signals: AlertSignal[] = [];

    if (rule.noDataTimeoutMinutes) {
      const lastSeenAt = device.lastSeenAt?.getTime();
      const timeoutMs = rule.noDataTimeoutMinutes * 60 * 1000;
      const stale = !lastSeenAt || now - lastSeenAt > timeoutMs;
      signals.push({
        eventType: TelemetryAlertEventType.NO_DATA_TIMEOUT,
        severity: TelemetryAlertSeverity.HIGH,
        triggered: stale,
        message: stale
          ? `No telemetry in the last ${rule.noDataTimeoutMinutes} minutes`
          : `Telemetry resumed within ${rule.noDataTimeoutMinutes} minutes`,
      });
    }

    if (rule.batteryLowThreshold !== null) {
      const battery = device.lastBatteryPct;
      const triggered = typeof battery === 'number' && battery < rule.batteryLowThreshold;
      signals.push({
        eventType: TelemetryAlertEventType.BATTERY_LOW,
        severity: battery !== null && battery !== undefined && battery <= 10
          ? TelemetryAlertSeverity.CRITICAL
          : TelemetryAlertSeverity.HIGH,
        triggered,
        message: triggered
          ? `Battery low (${battery}%) below threshold ${rule.batteryLowThreshold}%`
          : `Battery recovered above threshold ${rule.batteryLowThreshold}%`,
        metricKey: 'batteryPct',
        metricValue: battery ?? undefined,
      });
    }

    if (rule.signalLowThreshold !== null) {
      const signal = device.lastSignalPct;
      const triggered = typeof signal === 'number' && signal < rule.signalLowThreshold;
      signals.push({
        eventType: TelemetryAlertEventType.SIGNAL_LOW,
        severity: signal !== null && signal !== undefined && signal <= 15
          ? TelemetryAlertSeverity.CRITICAL
          : TelemetryAlertSeverity.MEDIUM,
        triggered,
        message: triggered
          ? `Signal low (${signal}%) below threshold ${rule.signalLowThreshold}%`
          : `Signal recovered above threshold ${rule.signalLowThreshold}%`,
        metricKey: 'signalPct',
        metricValue: signal ?? undefined,
      });
    }

    const metricKey = rule.sensorMetricKey;
    if (metricKey) {
      const current = this.readMetricValue(latestMetrics, metricKey);
      const previous = this.readMetricValue(previousMetrics, metricKey);

      if (rule.sensorMinValue !== null || rule.sensorMaxValue !== null) {
        const min = rule.sensorMinValue ? Number(rule.sensorMinValue) : undefined;
        const max = rule.sensorMaxValue ? Number(rule.sensorMaxValue) : undefined;

        const triggered =
          typeof current === 'number' &&
          ((typeof min === 'number' && current < min) ||
            (typeof max === 'number' && current > max));

        signals.push({
          eventType: TelemetryAlertEventType.SENSOR_OUT_OF_RANGE,
          severity: TelemetryAlertSeverity.HIGH,
          triggered,
          message: triggered
            ? `${metricKey}=${current} outside range [${min ?? '-∞'}, ${max ?? '+∞'}]`
            : `${metricKey} back within configured range`,
          metricKey,
          metricValue: current ?? undefined,
        });
      }

      if (rule.sensorDriftThreshold !== null) {
        const driftThreshold = Number(rule.sensorDriftThreshold);
        const drift =
          typeof current === 'number' && typeof previous === 'number'
            ? Math.abs(current - previous)
            : undefined;

        const triggered = typeof drift === 'number' && drift >= driftThreshold;

        signals.push({
          eventType: TelemetryAlertEventType.SENSOR_DRIFT,
          severity: TelemetryAlertSeverity.MEDIUM,
          triggered,
          message: triggered
            ? `${metricKey} drifted by ${drift?.toFixed(2)} (threshold ${driftThreshold})`
            : `${metricKey} drift normalized`,
          metricKey,
          metricValue: current ?? undefined,
          previousMetricValue: previous ?? undefined,
        });
      }
    }

    return signals;
  }

  private readMetricValue(metrics: Prisma.JsonValue | undefined, key: string) {
    if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) {
      return undefined;
    }

    const value = (metrics as Record<string, unknown>)[key];
    if (typeof value === 'number') {
      return value;
    }

    if (typeof value === 'string') {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) {
        return numeric;
      }
    }

    return undefined;
  }

  private async syncAlertEvent(
    deviceId: string,
    ruleId: string,
    signal: AlertSignal,
  ): Promise<
    | {
        action: 'OPENED' | 'OPEN_EXISTING' | 'RESOLVED';
        event: { id: string; triggeredWorkOrderId: string | null };
      }
    | null
  > {
    const existingOpen = await this.prisma.telemetryAlertEvent.findFirst({
      where: {
        deviceId,
        ruleId,
        eventType: signal.eventType,
        status: TelemetryAlertStatus.OPEN,
      },
      orderBy: { triggeredAt: 'desc' },
      select: {
        id: true,
        triggeredWorkOrderId: true,
      },
    });

    if (signal.triggered) {
      if (existingOpen) {
        return {
          action: 'OPEN_EXISTING',
          event: existingOpen,
        };
      }

      const created = await this.prisma.telemetryAlertEvent.create({
        data: {
          deviceId,
          ruleId,
          eventType: signal.eventType,
          severity: signal.severity,
          status: TelemetryAlertStatus.OPEN,
          message: signal.message,
          metricKey: signal.metricKey,
          metricValue: this.decimalOrUndefined(signal.metricValue),
          previousMetricValue: this.decimalOrUndefined(signal.previousMetricValue),
        },
        select: {
          id: true,
          triggeredWorkOrderId: true,
        },
      });

      return {
        action: 'OPENED',
        event: created,
      };
    }

    if (!existingOpen) {
      return null;
    }

    const resolved = await this.prisma.telemetryAlertEvent.update({
      where: { id: existingOpen.id },
      data: {
        status: TelemetryAlertStatus.RESOLVED,
        resolvedAt: new Date(),
      },
      select: {
        id: true,
        triggeredWorkOrderId: true,
      },
    });

    return {
      action: 'RESOLVED',
      event: resolved,
    };
  }

  private async autoCreateWorkOrderFromAlert(
    event: { id: string; triggeredWorkOrderId: string | null },
    rule: {
      priorityOverride: WorkOrderPriority | null;
    },
    device: TelemetryDevice,
    actorId: string,
  ) {
    if (!device.customerId) {
      return null;
    }

    const telemetryEvent = await this.prisma.telemetryAlertEvent.findUnique({
      where: { id: event.id },
    });

    if (!telemetryEvent || telemetryEvent.triggeredWorkOrderId) {
      return null;
    }

    const existing = await this.prisma.workOrder.findFirst({
      where: {
        customerId: device.customerId,
        siteId: device.siteId,
        installedAssetId: device.installedAssetId,
        status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS'] },
        description: { startsWith: `[AUTO ALERT ${telemetryEvent.eventType}]` },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existing) {
      await this.prisma.telemetryAlertEvent.update({
        where: { id: telemetryEvent.id },
        data: { triggeredWorkOrderId: existing.id },
      });
      return existing;
    }

    const workOrderNumber = await this.documentNumberService.next('WO');
    const serviceContractId = await this.resolveActiveServiceContractId(
      device.customerId,
      device.siteId,
    );

    const type: WorkOrderType =
      telemetryEvent.eventType === TelemetryAlertEventType.SENSOR_DRIFT ||
      telemetryEvent.eventType === TelemetryAlertEventType.SENSOR_OUT_OF_RANGE
        ? WorkOrderType.REPAIR
        : WorkOrderType.MAINTENANCE;

    const priority = rule.priorityOverride ?? this.severityToPriority(telemetryEvent.severity);

    const created = await this.prisma.workOrder.create({
      data: {
        workOrderNumber,
        type,
        customerId: device.customerId,
        siteId: device.siteId,
        installedAssetId: device.installedAssetId,
        serviceContractId,
        status: 'OPEN',
        priority,
        description: `[AUTO ALERT ${telemetryEvent.eventType}] ${telemetryEvent.message}`,
      },
    });

    await this.prisma.telemetryAlertEvent.update({
      where: { id: telemetryEvent.id },
      data: {
        triggeredWorkOrderId: created.id,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'AUTO_CREATE_WORK_ORDER_FROM_TELEMETRY_ALERT',
      entityName: 'WorkOrder',
      entityId: created.id,
      afterData: created,
      metadata: {
        telemetryAlertEventId: telemetryEvent.id,
      },
    });

    return created;
  }

  private severityToPriority(severity: TelemetryAlertSeverity): WorkOrderPriority {
    if (severity === TelemetryAlertSeverity.CRITICAL) {
      return WorkOrderPriority.CRITICAL;
    }

    if (severity === TelemetryAlertSeverity.HIGH) {
      return WorkOrderPriority.HIGH;
    }

    if (severity === TelemetryAlertSeverity.MEDIUM) {
      return WorkOrderPriority.MEDIUM;
    }

    return WorkOrderPriority.LOW;
  }

  private async resolveActiveServiceContractId(customerId: string, siteId?: string | null) {
    const now = new Date();

    if (siteId) {
      const siteContract = await this.prisma.serviceContract.findFirst({
        where: {
          customerId,
          siteId,
          status: 'ACTIVE',
          startDate: { lte: now },
          OR: [{ endDate: null }, { endDate: { gte: now } }],
        },
        orderBy: { startDate: 'desc' },
      });

      if (siteContract) {
        return siteContract.id;
      }
    }

    const customerContract = await this.prisma.serviceContract.findFirst({
      where: {
        customerId,
        siteId: null,
        status: 'ACTIVE',
        startDate: { lte: now },
        OR: [{ endDate: null }, { endDate: { gte: now } }],
      },
      orderBy: { startDate: 'desc' },
    });

    return customerContract?.id;
  }

  private async ensureDefaultRules() {
    await this.prisma.telemetryAlertRule.upsert({
      where: { code: 'DEFAULT_STATION_HEALTH' },
      create: {
        code: 'DEFAULT_STATION_HEALTH',
        name: 'Default station health',
        enabled: true,
        equipmentType: 'STATION',
        noDataTimeoutMinutes: 45,
        batteryLowThreshold: 20,
        signalLowThreshold: 25,
      },
      update: {},
    });

    await this.prisma.telemetryAlertRule.upsert({
      where: { code: 'DEFAULT_SOIL_PROBE' },
      create: {
        code: 'DEFAULT_SOIL_PROBE',
        name: 'Default soil probe range',
        enabled: true,
        equipmentType: 'SOIL_PROBE',
        noDataTimeoutMinutes: 60,
        batteryLowThreshold: 20,
        signalLowThreshold: 20,
        sensorMetricKey: 'moisturePct',
        sensorMinValue: new Prisma.Decimal(10),
        sensorMaxValue: new Prisma.Decimal(45),
        sensorDriftThreshold: new Prisma.Decimal(10),
      },
      update: {},
    });
  }
}
