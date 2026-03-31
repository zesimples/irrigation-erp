import { Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class KpiSnapshotsService {
  constructor(private readonly prisma: PrismaService) {}

  async refreshGlobal(
    tx?: Prisma.TransactionClient,
    options?: { refreshedByJobId?: string | null },
  ) {
    const client: Prisma.TransactionClient | PrismaClient = tx ?? this.prisma;

    const [openWorkOrders, lowStockAlerts, pendingPurchaseOrders, openActivities] =
      await Promise.all([
        client.workOrder.count({
          where: { status: { notIn: ['COMPLETED', 'CANCELLED'] } },
        }),
        client.stockAlert.count({ where: { status: 'OPEN' } }),
        client.purchaseOrder.count({
          where: { status: { in: ['ISSUED', 'PARTIALLY_RECEIVED'] } },
        }),
        client.activity.count({ where: { status: 'OPEN' } }),
      ]);

    const snapshot = await client.kpiSnapshot.upsert({
      where: { snapshotKey: 'GLOBAL' },
      create: {
        snapshotKey: 'GLOBAL',
        openWorkOrders,
        lowStockAlerts,
        pendingPurchaseOrders,
        openActivities,
        refreshedByJobId: options?.refreshedByJobId ?? null,
      },
      update: {
        openWorkOrders,
        lowStockAlerts,
        pendingPurchaseOrders,
        openActivities,
        refreshedByJobId: options?.refreshedByJobId ?? null,
      },
    });

    await this.refreshIrrigationMaterializedSnapshot(tx, options);

    return snapshot;
  }

  async getGlobal() {
    const snapshot = await this.prisma.kpiSnapshot.findUnique({
      where: { snapshotKey: 'GLOBAL' },
    });

    if (snapshot) {
      return snapshot;
    }

    return this.refreshGlobal();
  }

  async refreshIrrigationMaterializedSnapshot(
    tx?: Prisma.TransactionClient,
    options?: { refreshedByJobId?: string | null },
  ) {
    const client: Prisma.TransactionClient | PrismaClient = tx ?? this.prisma;

    const devices = await client.telemetryDevice.findMany({
      select: {
        lastSeenAt: true,
        stale: true,
        healthStatus: true,
      },
    });

    const freshnessMinutes = devices
      .map((device) => {
        if (!device.lastSeenAt) {
          return null;
        }
        return Math.max(0, Math.round((Date.now() - device.lastSeenAt.getTime()) / 60000));
      })
      .filter((value): value is number => value !== null);

    const avgDataFreshnessMinutes =
      freshnessMinutes.length > 0
        ? Math.round(
            freshnessMinutes.reduce((sum, value) => sum + value, 0) / freshnessMinutes.length,
          )
        : 0;

    const [activeDevicesHealthy, activeDevicesWarning, activeDevicesCritical, staleDevices] =
      await Promise.all([
        client.telemetryDevice.count({ where: { healthStatus: 'HEALTHY', stale: false } }),
        client.telemetryDevice.count({
          where: { healthStatus: { in: ['WARNING', 'OFFLINE'] }, stale: false },
        }),
        client.telemetryDevice.count({ where: { healthStatus: 'CRITICAL', stale: false } }),
        client.telemetryDevice.count({ where: { stale: true } }),
      ]);

    const completedWorkOrders = await client.workOrder.findMany({
      where: {
        type: { in: ['MAINTENANCE', 'REPAIR'] },
        status: 'COMPLETED',
        completedAt: { not: null },
        installedAssetId: { not: null },
      },
      include: {
        installedAsset: {
          include: {
            product: true,
          },
        },
      },
      take: 1000,
      orderBy: {
        completedAt: 'desc',
      },
    });

    const mttrAccumulator = new Map<string, { totalHours: number; count: number }>();
    for (const workOrder of completedWorkOrders) {
      if (!workOrder.completedAt || !workOrder.installedAsset?.product) {
        continue;
      }

      const equipmentType = workOrder.installedAsset.product.name;
      const durationHours = Math.max(
        0,
        (workOrder.completedAt.getTime() - workOrder.createdAt.getTime()) / (1000 * 60 * 60),
      );

      const current = mttrAccumulator.get(equipmentType) ?? { totalHours: 0, count: 0 };
      current.totalHours += durationHours;
      current.count += 1;
      mttrAccumulator.set(equipmentType, current);
    }

    const mttrByEquipmentType: Record<string, number> = {};
    for (const [equipmentType, accumulator] of mttrAccumulator) {
      mttrByEquipmentType[equipmentType] = Number(
        (accumulator.totalHours / accumulator.count).toFixed(2),
      );
    }

    const repairCounts = await client.workOrder.groupBy({
      by: ['installedAssetId'],
      where: {
        type: 'REPAIR',
        status: 'COMPLETED',
        installedAssetId: { not: null },
      },
      _count: {
        _all: true,
      },
    });

    const repeatedAssetIds = repairCounts
      .filter((entry) => (entry._count._all ?? 0) > 1)
      .map((entry) => entry.installedAssetId)
      .filter((value): value is string => Boolean(value));

    const repeatFailuresByModel: Record<string, number> = {};

    if (repeatedAssetIds.length > 0) {
      const assets = await client.installedAsset.findMany({
        where: { id: { in: repeatedAssetIds } },
        include: { product: true },
      });

      const assetById = new Map(assets.map((asset) => [asset.id, asset]));
      for (const entry of repairCounts) {
        if (!entry.installedAssetId || (entry._count._all ?? 0) <= 1) {
          continue;
        }

        const asset = assetById.get(entry.installedAssetId);
        const modelKey = asset?.product?.sku ?? asset?.product?.name ?? 'UNKNOWN_MODEL';
        repeatFailuresByModel[modelKey] =
          (repeatFailuresByModel[modelKey] ?? 0) + (entry._count._all ?? 0);
      }
    }

    return client.irrigationKpiMaterializedSnapshot.upsert({
      where: { snapshotKey: 'GLOBAL' },
      create: {
        snapshotKey: 'GLOBAL',
        activeDevicesHealthy,
        activeDevicesWarning,
        activeDevicesCritical,
        staleDevices,
        avgDataFreshnessMinutes,
        mttrByEquipmentType: mttrByEquipmentType as Prisma.InputJsonValue,
        repeatFailuresByModel: repeatFailuresByModel as Prisma.InputJsonValue,
        refreshedByJobId: options?.refreshedByJobId ?? null,
      },
      update: {
        activeDevicesHealthy,
        activeDevicesWarning,
        activeDevicesCritical,
        staleDevices,
        avgDataFreshnessMinutes,
        mttrByEquipmentType: mttrByEquipmentType as Prisma.InputJsonValue,
        repeatFailuresByModel: repeatFailuresByModel as Prisma.InputJsonValue,
        refreshedByJobId: options?.refreshedByJobId ?? null,
      },
    });
  }

  async getIrrigationMaterializedSnapshot() {
    const snapshot = await this.prisma.irrigationKpiMaterializedSnapshot.findUnique({
      where: { snapshotKey: 'GLOBAL' },
    });

    if (snapshot) {
      return snapshot;
    }

    return this.refreshIrrigationMaterializedSnapshot();
  }
}
