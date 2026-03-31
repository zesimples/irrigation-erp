import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssetEventType,
  MovementType,
  Prisma,
  SerialLocationEventType,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { DocumentNumberService } from '../common/services/document-number.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { RecordAccessService } from '../access-control/record-access.service';
import { StateMachineService } from '../state-machine/state-machine.service';
import { KpiSnapshotsService } from '../kpi-snapshots/kpi-snapshots.service';
import { AddAssetCalibrationDto } from './dto/add-asset-calibration.dto';
import { CompleteInstallationDto } from './dto/complete-installation.dto';
import { ReplaceAssetSerialDto } from './dto/replace-asset-serial.dto';
import { UpdateAssetDigitalTwinDto } from './dto/update-asset-digital-twin.dto';

@Injectable()
export class InstalledAssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly documentNumberService: DocumentNumberService,
    private readonly idempotencyService: IdempotencyService,
    private readonly stateMachineService: StateMachineService,
    private readonly recordAccessService: RecordAccessService,
    private readonly kpiSnapshotsService: KpiSnapshotsService,
  ) {}

  async listAssets(user: AuthUser) {
    const where = this.recordAccessService.installedAssetWhere(user);

    return this.prisma.installedAsset.findMany({
      where,
      include: {
        customer: true,
        site: true,
        product: true,
        serialUnit: true,
        historyEvents: true,
        calibrationHistory: {
          orderBy: { calibratedAt: 'desc' },
          take: 3,
        },
        telemetryDevice: true,
      },
      orderBy: { installedAt: 'desc' },
    });
  }

  async getAsset(assetId: string, user: AuthUser) {
    const asset = await this.prisma.installedAsset.findUnique({
      where: { id: assetId },
      include: {
        customer: true,
        site: true,
        product: true,
        serialUnit: true,
        historyEvents: {
          orderBy: { createdAt: 'asc' },
        },
        calibrationHistory: {
          orderBy: { calibratedAt: 'desc' },
        },
        telemetryDevice: true,
        installationWorkOrder: {
          select: {
            assignedTechnicianId: true,
          },
        },
        maintenanceWorkOrders: {
          select: {
            assignedTechnicianId: true,
          },
        },
      },
    });

    if (!asset) {
      throw new NotFoundException(`Installed asset ${assetId} not found`);
    }

    this.recordAccessService.assertInstalledAssetAccess(user, {
      installationWorkOrderAssignedTechnicianId:
        asset.installationWorkOrder?.assignedTechnicianId,
      maintenanceAssignedTechnicianIds: asset.maintenanceWorkOrders
        .map((workOrder) => workOrder.assignedTechnicianId)
        .filter((value): value is string => Boolean(value)),
    });

    return asset;
  }

  async updateDigitalTwin(
    assetId: string,
    dto: UpdateAssetDigitalTwinDto,
    actorId: string,
    user: AuthUser,
  ) {
    const asset = await this.getAsset(assetId, user);

    const updated = await this.prisma.installedAsset.update({
      where: { id: assetId },
      data: {
        firmwareVersion: dto.firmwareVersion,
        installationDepthCm:
          dto.installationDepthCm !== undefined
            ? new Prisma.Decimal(dto.installationDepthCm)
            : undefined,
        irrigationZone: dto.irrigationZone,
        cropContext: dto.cropContext,
        soilContext: dto.soilContext,
        lastCalibrationAt: dto.lastCalibrationAt
          ? new Date(dto.lastCalibrationAt)
          : undefined,
        calibrationIntervalDays: dto.calibrationIntervalDays,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'UPDATE_ASSET_DIGITAL_TWIN',
      entityName: 'InstalledAsset',
      entityId: assetId,
      beforeData: asset,
      afterData: updated,
    });

    return this.getAsset(assetId, user);
  }

  async addCalibrationEvent(
    assetId: string,
    dto: AddAssetCalibrationDto,
    actorId: string,
    user: AuthUser,
  ) {
    await this.getAsset(assetId, user);

    const calibratedAt = new Date(dto.calibratedAt);

    const calibration = await this.prisma.$transaction(async (tx) => {
      const created = await tx.installedAssetCalibration.create({
        data: {
          installedAssetId: assetId,
          calibratedAt,
          calibrationType: dto.calibrationType,
          notes: dto.notes,
          performedById: actorId,
        },
      });

      await tx.installedAsset.update({
        where: { id: assetId },
        data: {
          lastCalibrationAt: calibratedAt,
        },
      });

      return created;
    });

    await this.auditService.log({
      actorId,
      action: 'ADD_ASSET_CALIBRATION_EVENT',
      entityName: 'InstalledAssetCalibration',
      entityId: calibration.id,
      afterData: calibration,
    });

    return this.getAsset(assetId, user);
  }

  async replaceAssetSerialChain(
    assetId: string,
    dto: ReplaceAssetSerialDto,
    actorId: string,
    user: AuthUser,
  ) {
    const asset = await this.getAsset(assetId, user);

    if (!asset.serialUnitId) {
      throw new BadRequestException('Asset does not have an installed serial to replace');
    }

    if (asset.serialUnitId === dto.newSerialUnitId) {
      throw new BadRequestException('newSerialUnitId must differ from current installed serial');
    }

    const currentSerial = await this.prisma.serialUnit.findUnique({
      where: { id: asset.serialUnitId },
    });

    if (!currentSerial) {
      throw new NotFoundException(`Current serial ${asset.serialUnitId} not found`);
    }

    const replacementSerial = await this.prisma.serialUnit.findUnique({
      where: { id: dto.newSerialUnitId },
    });

    if (!replacementSerial) {
      throw new NotFoundException(`Replacement serial ${dto.newSerialUnitId} not found`);
    }

    if (replacementSerial.productId !== asset.productId) {
      throw new BadRequestException('Replacement serial must match the asset product');
    }

    if (!['IN_STOCK', 'RESERVED', 'RETURNED'].includes(replacementSerial.status)) {
      throw new BadRequestException(
        `Replacement serial must be IN_STOCK/RESERVED/RETURNED. Current: ${replacementSerial.status}`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.serialUnit.update({
        where: { id: currentSerial.id },
        data: {
          status: 'RETURNED',
          salesOrderItemId: null,
        },
      });

      await tx.serialUnit.update({
        where: { id: replacementSerial.id },
        data: {
          status: 'INSTALLED',
          currentLocationId: null,
          warehouseId: null,
        },
      });

      await tx.installedAsset.update({
        where: { id: assetId },
        data: {
          serialUnitId: replacementSerial.id,
        },
      });

      await tx.serialLocationHistory.create({
        data: {
          serialUnitId: currentSerial.id,
          fromLocationId: currentSerial.currentLocationId,
          toLocationId: replacementSerial.currentLocationId,
          eventType: SerialLocationEventType.RETURN,
          referenceType: 'SERIAL_REPLACEMENT',
          referenceId: assetId,
          movedById: actorId,
          notes: `Replaced by ${replacementSerial.serialNumber}. ${dto.reason}`,
        },
      });

      await tx.serialLocationHistory.create({
        data: {
          serialUnitId: replacementSerial.id,
          fromLocationId: replacementSerial.currentLocationId,
          toLocationId: null,
          eventType: SerialLocationEventType.INSTALLATION,
          referenceType: 'SERIAL_REPLACEMENT',
          referenceId: assetId,
          movedById: actorId,
          notes: `Replacing ${currentSerial.serialNumber}. ${dto.reason}`,
        },
      });

      await tx.assetHistoryEvent.create({
        data: {
          installedAssetId: assetId,
          workOrderId: dto.workOrderId,
          eventType: AssetEventType.REPAIR,
          notes: `Serial replacement ${currentSerial.serialNumber} -> ${replacementSerial.serialNumber}. ${dto.reason}`,
          performedById: actorId,
        },
      });
    });

    await this.auditService.log({
      actorId,
      action: 'REPLACE_ASSET_SERIAL_CHAIN',
      entityName: 'InstalledAsset',
      entityId: assetId,
      metadata: {
        previousSerialUnitId: currentSerial.id,
        newSerialUnitId: replacementSerial.id,
        reason: dto.reason,
        workOrderId: dto.workOrderId,
      },
    });

    return this.getAsset(assetId, user);
  }

  async completeInstallationFromWorkOrder(
    workOrderId: string,
    dto: CompleteInstallationDto,
    actorId: string,
    idempotencyKey?: string,
    actor?: AuthUser,
  ) {
    return this.idempotencyService.execute({
      scope: `install-work-order:${workOrderId}`,
      key: idempotencyKey,
      actorId,
      payload: dto,
      execute: async () => {
        const installedAt = dto.installedAt ? new Date(dto.installedAt) : new Date();

        const result = await this.prisma.$transaction(async (tx) => {
          const workOrder = await tx.workOrder.findUnique({
            where: { id: workOrderId },
            include: {
              salesOrder: {
                include: {
                  items: { include: { product: true } },
                },
              },
            },
          });

          if (!workOrder) {
            throw new NotFoundException(`Work order ${workOrderId} not found`);
          }

          if (actor) {
            this.recordAccessService.assertWorkOrderAccess(actor, {
              assignedTechnicianId: workOrder.assignedTechnicianId,
            });
          }

          if (workOrder.type !== 'INSTALLATION') {
            throw new BadRequestException(
              'Only INSTALLATION work orders can complete installation',
            );
          }

          this.stateMachineService.assertTransitionAllowed(
            'WORK_ORDER',
            workOrder.status,
            'COMPLETED',
            {
              actorId,
              actorRoles: actor?.roles,
              assignedTechnicianId: workOrder.assignedTechnicianId,
              enforceAssignee: Boolean(actor),
            },
          );

          if (!workOrder.salesOrderId || !workOrder.salesOrder) {
            throw new BadRequestException(
              'Installation work order must reference a sales order',
            );
          }

          const activeReservation = await tx.stockReservation.findFirst({
            where: {
              salesOrderId: workOrder.salesOrderId,
              status: 'ACTIVE',
            },
            include: {
              lines: {
                include: {
                  serialUnit: true,
                },
              },
              sourceLocation: true,
            },
            orderBy: { createdAt: 'desc' },
          });

          if (!activeReservation) {
            throw new BadRequestException(
              'No active stock reservation found for sales order',
            );
          }

          const createdAssets: string[] = [];

          for (const item of workOrder.salesOrder.items) {
            const toInstall = item.quantityReserved - item.quantityInstalled;
            if (toInstall <= 0) {
              continue;
            }

            const balance = await tx.inventoryBalance.findUnique({
              where: {
                productId_locationId: {
                  productId: item.productId,
                  locationId: activeReservation.sourceLocationId,
                },
              },
            });

            if (
              !balance ||
              balance.quantityReserved < toInstall ||
              balance.quantityOnHand < toInstall
            ) {
              throw new BadRequestException(
                `Inventory balance inconsistent for product ${item.product.sku} during installation`,
              );
            }

            const reservationLines = activeReservation.lines.filter(
              (line) => line.salesOrderItemId === item.id,
            );

            if (item.product.requiresSerial) {
              const serialLines = reservationLines.filter((line) => line.serialUnitId);
              if (serialLines.length < toInstall) {
                throw new BadRequestException(
                  `Not enough reserved serial units for product ${item.product.sku}`,
                );
              }

              for (const line of serialLines.slice(0, toInstall)) {
                const assetTag = await this.documentNumberService.next('AST', tx);

                const asset = await tx.installedAsset.create({
                  data: {
                    assetTag,
                    customerId: workOrder.customerId,
                    siteId: workOrder.siteId,
                    productId: item.productId,
                    serialUnitId: line.serialUnitId!,
                    salesOrderItemId: item.id,
                    installationWorkOrderId: workOrder.id,
                    installedAt,
                    warrantyUntil: new Date(
                      installedAt.getTime() + 365 * 24 * 60 * 60 * 1000,
                    ),
                    status: 'ACTIVE',
                  },
                });

                await tx.serialUnit.update({
                  where: { id: line.serialUnitId! },
                  data: {
                    status: 'INSTALLED',
                    currentLocationId: null,
                    warehouseId: null,
                  },
                });

                await tx.assetHistoryEvent.create({
                  data: {
                    installedAssetId: asset.id,
                    workOrderId: workOrder.id,
                    eventType: AssetEventType.INSTALLED,
                    notes: dto.notes,
                    performedById: actorId,
                  },
                });

                await tx.stockMovement.create({
                  data: {
                    productId: item.productId,
                    warehouseId: activeReservation.warehouseId,
                    fromLocationId: activeReservation.sourceLocationId,
                    movementType: MovementType.INSTALLATION,
                    quantity: 1,
                    referenceType: 'WORK_ORDER',
                    referenceId: workOrder.id,
                    serialUnitId: line.serialUnitId!,
                  },
                });

                await tx.serialLocationHistory.create({
                  data: {
                    serialUnitId: line.serialUnitId!,
                    fromLocationId: activeReservation.sourceLocationId,
                    toLocationId: null,
                    eventType: SerialLocationEventType.INSTALLATION,
                    referenceType: 'WORK_ORDER',
                    referenceId: workOrder.id,
                    movedById: actorId,
                    notes: dto.notes,
                  },
                });

                createdAssets.push(asset.id);
              }
            } else {
              for (let i = 0; i < toInstall; i += 1) {
                const assetTag = await this.documentNumberService.next('AST', tx);

                const asset = await tx.installedAsset.create({
                  data: {
                    assetTag,
                    customerId: workOrder.customerId,
                    siteId: workOrder.siteId,
                    productId: item.productId,
                    salesOrderItemId: item.id,
                    installationWorkOrderId: workOrder.id,
                    installedAt,
                    warrantyUntil: new Date(
                      installedAt.getTime() + 365 * 24 * 60 * 60 * 1000,
                    ),
                    status: 'ACTIVE',
                  },
                });

                await tx.assetHistoryEvent.create({
                  data: {
                    installedAssetId: asset.id,
                    workOrderId: workOrder.id,
                    eventType: AssetEventType.INSTALLED,
                    notes: dto.notes,
                    performedById: actorId,
                  },
                });

                createdAssets.push(asset.id);
              }

              await tx.stockMovement.create({
                data: {
                  productId: item.productId,
                  warehouseId: activeReservation.warehouseId,
                  fromLocationId: activeReservation.sourceLocationId,
                  movementType: MovementType.INSTALLATION,
                  quantity: toInstall,
                  referenceType: 'WORK_ORDER',
                  referenceId: workOrder.id,
                },
              });
            }

            const decrement = await tx.inventoryBalance.updateMany({
              where: {
                productId: item.productId,
                locationId: activeReservation.sourceLocationId,
                quantityOnHand: { gte: toInstall },
                quantityReserved: { gte: toInstall },
              },
              data: {
                quantityOnHand: { decrement: toInstall },
                quantityReserved: { decrement: toInstall },
              },
            });

            if (decrement.count === 0) {
              throw new BadRequestException(
                `Inventory changed during installation for ${item.product.sku}`,
              );
            }

            await tx.salesOrderItem.update({
              where: { id: item.id },
              data: {
                quantityInstalled: { increment: toInstall },
              },
            });
          }

          if (createdAssets.length === 0) {
            throw new BadRequestException('No assets were installed from this work order');
          }

          await tx.stockReservation.update({
            where: { id: activeReservation.id },
            data: {
              status: 'CONSUMED',
              releasedAt: new Date(),
            },
          });

          await tx.workOrder.update({
            where: { id: workOrder.id },
            data: {
              status: 'COMPLETED',
              completedById: actorId,
              completedAt: new Date(),
              completionNotes: dto.notes,
            },
          });

          await this.stateMachineService.enforceAndRecord({
            entityType: 'WORK_ORDER',
            entityId: workOrder.id,
            fromState: workOrder.status,
            toState: 'COMPLETED',
            triggerAction: 'COMPLETE_INSTALLATION',
            actorId,
            tx,
            context: {
              actorRoles: actor?.roles,
              assignedTechnicianId: workOrder.assignedTechnicianId,
              enforceAssignee: Boolean(actor),
            },
            metadata: dto.notes ? ({ notes: dto.notes } as { notes: string }) : undefined,
          });

          await this.upsertCloseReport(tx, workOrder.id, dto);
          await this.consumeIncludedVisitIfEligible(tx, workOrder.id, dto.notes);

          const refreshedItems = await tx.salesOrderItem.findMany({
            where: { salesOrderId: workOrder.salesOrderId },
          });
          const fulfilled = refreshedItems.every(
            (salesOrderItem) =>
              salesOrderItem.quantityInstalled >= salesOrderItem.quantityOrdered,
          );

          const nextSalesOrderStatus = fulfilled ? 'FULFILLED' : 'PARTIALLY_FULFILLED';

          this.stateMachineService.assertTransitionAllowed(
            'SALES_ORDER',
            workOrder.salesOrder.status,
            nextSalesOrderStatus,
          );

          await tx.salesOrder.update({
            where: { id: workOrder.salesOrderId },
            data: {
              status: nextSalesOrderStatus,
            },
          });

          await this.stateMachineService.enforceAndRecord({
            entityType: 'SALES_ORDER',
            entityId: workOrder.salesOrderId,
            fromState: workOrder.salesOrder.status,
            toState: nextSalesOrderStatus,
            triggerAction: 'COMPLETE_INSTALLATION',
            actorId,
            tx,
            metadata: {
              workOrderId: workOrder.id,
              installedAssetCount: createdAssets.length,
            } as Prisma.InputJsonValue,
          });

          return {
            workOrderId: workOrder.id,
            installedAssetIds: createdAssets,
            reservationId: activeReservation.id,
          };
        });

        await this.auditService.log({
          actorId,
          action: 'COMPLETE_INSTALLATION',
          entityName: 'WorkOrder',
          entityId: workOrderId,
          afterData: result,
          metadata: { notes: dto.notes },
        });

        await this.kpiSnapshotsService.refreshGlobal();

        return result;
      },
    });
  }

  private async upsertCloseReport(
    tx: Prisma.TransactionClient,
    workOrderId: string,
    dto: CompleteInstallationDto,
  ) {
    if (!dto.closeReport && !dto.notes) {
      return;
    }

    await tx.workOrderCloseReport.upsert({
      where: { workOrderId },
      create: {
        workOrderId,
        summaryNotes: dto.notes,
        checklist: (dto.closeReport?.checklist ?? undefined) as Prisma.InputJsonValue | undefined,
        partsUsed: (dto.closeReport?.partsUsed ?? undefined) as Prisma.InputJsonValue | undefined,
        photos: (dto.closeReport?.photos ?? undefined) as Prisma.InputJsonValue | undefined,
        signature: (dto.closeReport?.signature ?? undefined) as Prisma.InputJsonValue | undefined,
        offlineQueuedAt: dto.closeReport?.offlineQueuedAt
          ? new Date(dto.closeReport.offlineQueuedAt)
          : undefined,
        submittedFrom: dto.closeReport?.submittedFrom,
      },
      update: {
        summaryNotes: dto.notes,
        checklist: (dto.closeReport?.checklist ?? undefined) as Prisma.InputJsonValue | undefined,
        partsUsed: (dto.closeReport?.partsUsed ?? undefined) as Prisma.InputJsonValue | undefined,
        photos: (dto.closeReport?.photos ?? undefined) as Prisma.InputJsonValue | undefined,
        signature: (dto.closeReport?.signature ?? undefined) as Prisma.InputJsonValue | undefined,
        offlineQueuedAt: dto.closeReport?.offlineQueuedAt
          ? new Date(dto.closeReport.offlineQueuedAt)
          : undefined,
        submittedFrom: dto.closeReport?.submittedFrom,
      },
    });
  }

  private async consumeIncludedVisitIfEligible(
    tx: Prisma.TransactionClient,
    workOrderId: string,
    notes?: string,
  ) {
    const workOrder = await tx.workOrder.findUnique({
      where: { id: workOrderId },
      include: {
        serviceContract: true,
      },
    });

    if (!workOrder?.serviceContractId || !workOrder.serviceContract) {
      return;
    }

    const contract = workOrder.serviceContract;
    if (contract.status !== 'ACTIVE' || contract.includedVisits <= 0) {
      return;
    }

    const existingVisit = await tx.serviceContractVisit.findUnique({
      where: { workOrderId },
    });

    if (existingVisit || contract.consumedVisits >= contract.includedVisits) {
      return;
    }

    await tx.serviceContractVisit.create({
      data: {
        contractId: contract.id,
        workOrderId,
        notes,
      },
    });

    await tx.serviceContract.update({
      where: { id: contract.id },
      data: {
        consumedVisits: {
          increment: 1,
        },
      },
    });
  }
}
