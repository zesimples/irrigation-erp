import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MovementType,
  Prisma,
  SerialLocationEventType,
  SerialStatus,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { DocumentNumberService } from '../common/services/document-number.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { toFixedAmount } from '../common/utils/identifier.util';
import { PrismaService } from '../prisma/prisma.service';
import { StateMachineService } from '../state-machine/state-machine.service';
import { KpiSnapshotsService } from '../kpi-snapshots/kpi-snapshots.service';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { ReceivePurchaseOrderDto } from './dto/receive-purchase-order.dto';

@Injectable()
export class PurchasingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly documentNumberService: DocumentNumberService,
    private readonly idempotencyService: IdempotencyService,
    private readonly stateMachineService: StateMachineService,
    private readonly kpiSnapshotsService: KpiSnapshotsService,
  ) {}

  async createSupplier(dto: CreateSupplierDto, actorId: string) {
    const supplier = await this.prisma.supplier.create({
      data: {
        code: dto.code,
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_SUPPLIER',
      entityName: 'Supplier',
      entityId: supplier.id,
      afterData: supplier,
    });

    return supplier;
  }

  async createPurchaseOrder(dto: CreatePurchaseOrderDto, actorId: string) {
    const [supplier, warehouse] = await Promise.all([
      this.prisma.supplier.findUnique({ where: { id: dto.supplierId } }),
      this.prisma.warehouse.findUnique({ where: { id: dto.warehouseId } }),
    ]);

    if (!supplier || !warehouse) {
      throw new NotFoundException('Supplier or warehouse not found');
    }

    const productIds = dto.items.map((x) => x.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, active: true },
    });

    if (products.length !== productIds.length) {
      throw new BadRequestException('Invalid products in purchase order');
    }

    const poNumber = await this.documentNumberService.next('PO');

    const po = await this.prisma.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: dto.supplierId,
        warehouseId: dto.warehouseId,
        status: 'DRAFT',
        createdById: actorId,
        items: {
          create: dto.items.map((item) => ({
            productId: item.productId,
            quantityOrdered: item.quantityOrdered,
            quantityReceived: 0,
            unitCost: new Prisma.Decimal(toFixedAmount(item.unitCost)),
          })),
        },
      },
      include: { items: true },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_PURCHASE_ORDER',
      entityName: 'PurchaseOrder',
      entityId: po.id,
      afterData: po,
    });

    return po;
  }

  async issuePurchaseOrder(purchaseOrderId: string, actorId: string) {
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id: purchaseOrderId },
    });

    if (!po) {
      throw new NotFoundException(`Purchase order ${purchaseOrderId} not found`);
    }

    this.stateMachineService.assertTransitionAllowed(
      'PURCHASE_ORDER',
      po.status,
      'ISSUED',
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.purchaseOrder.update({
        where: { id: purchaseOrderId },
        data: { status: 'ISSUED' },
      });

      await this.stateMachineService.enforceAndRecord({
        entityType: 'PURCHASE_ORDER',
        entityId: purchaseOrderId,
        fromState: po.status,
        toState: 'ISSUED',
        triggerAction: 'ISSUE_PURCHASE_ORDER',
        actorId,
        tx,
      });

      return next;
    });

    await this.auditService.log({
      actorId,
      action: 'ISSUE_PURCHASE_ORDER',
      entityName: 'PurchaseOrder',
      entityId: purchaseOrderId,
      beforeData: po,
      afterData: updated,
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return updated;
  }

  async receivePurchaseOrder(
    purchaseOrderId: string,
    dto: ReceivePurchaseOrderDto,
    actorId: string,
    idempotencyKey?: string,
  ) {
    return this.idempotencyService.execute({
      scope: `receive-po:${purchaseOrderId}`,
      key: idempotencyKey,
      actorId,
      payload: dto,
      execute: async () => {
        const po = await this.prisma.purchaseOrder.findUnique({
          where: { id: purchaseOrderId },
          include: {
            warehouse: {
              include: {
                defaultLocation: true,
              },
            },
            items: {
              include: {
                product: true,
              },
            },
          },
        });

        if (!po) {
          throw new NotFoundException(`Purchase order ${purchaseOrderId} not found`);
        }

        if (!po.warehouse.defaultLocation) {
          throw new NotFoundException('Warehouse does not have a default stock location');
        }

        if (!['ISSUED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
          throw new BadRequestException('Purchase order must be ISSUED/PARTIALLY_RECEIVED');
        }

        const itemMap = new Map(po.items.map((item) => [item.id, item]));

        for (const line of dto.lines) {
          const poItem = itemMap.get(line.purchaseOrderItemId);
          if (!poItem) {
            throw new BadRequestException(
              `purchaseOrderItemId ${line.purchaseOrderItemId} not in purchase order`,
            );
          }

          const remaining = poItem.quantityOrdered - poItem.quantityReceived;
          if (line.quantity > remaining) {
            throw new BadRequestException(
              `Received quantity exceeds remaining for item ${line.purchaseOrderItemId}`,
            );
          }

          if (poItem.product.requiresSerial) {
            if (!line.serialNumbers || line.serialNumbers.length !== line.quantity) {
              throw new BadRequestException(
                `Serialized product ${poItem.product.sku} requires serialNumbers length equal to quantity`,
              );
            }
          }
        }

        const receipt = await this.prisma.$transaction(async (tx) => {
          const grnNumber = await this.documentNumberService.next('GRN', tx);

          const createdReceipt = await tx.goodsReceipt.create({
            data: {
              grnNumber,
              purchaseOrderId,
              receivedById: actorId,
            },
          });

          for (const line of dto.lines) {
            const poItem = itemMap.get(line.purchaseOrderItemId)!;

            await tx.purchaseOrderItem.update({
              where: { id: poItem.id },
              data: { quantityReceived: { increment: line.quantity } },
            });

            await tx.inventoryBalance.upsert({
              where: {
                productId_locationId: {
                  productId: poItem.productId,
                  locationId: po.warehouse.defaultLocation!.id,
                },
              },
              create: {
                productId: poItem.productId,
                warehouseId: po.warehouseId,
                locationId: po.warehouse.defaultLocation!.id,
                quantityOnHand: line.quantity,
                quantityReserved: 0,
              },
              update: {
                quantityOnHand: { increment: line.quantity },
                warehouseId: po.warehouseId,
              },
            });

            if (poItem.product.requiresSerial) {
              for (const serial of line.serialNumbers ?? []) {
                const serialUnit = await tx.serialUnit.create({
                  data: {
                    serialNumber: serial,
                    productId: poItem.productId,
                    warehouseId: po.warehouseId,
                    currentLocationId: po.warehouse.defaultLocation!.id,
                    status: SerialStatus.IN_STOCK,
                  },
                });

                await tx.goodsReceiptLine.create({
                  data: {
                    goodsReceiptId: createdReceipt.id,
                    purchaseOrderItemId: poItem.id,
                    productId: poItem.productId,
                    quantity: 1,
                    serialNumber: serial,
                  },
                });

                await tx.stockMovement.create({
                  data: {
                    productId: poItem.productId,
                    warehouseId: po.warehouseId,
                    toLocationId: po.warehouse.defaultLocation!.id,
                    movementType: MovementType.INBOUND,
                    quantity: 1,
                    referenceType: 'GOODS_RECEIPT',
                    referenceId: createdReceipt.id,
                    serialUnitId: serialUnit.id,
                  },
                });

                await tx.serialLocationHistory.create({
                  data: {
                    serialUnitId: serialUnit.id,
                    fromLocationId: null,
                    toLocationId: po.warehouse.defaultLocation!.id,
                    eventType: SerialLocationEventType.RECEIPT,
                    referenceType: 'GOODS_RECEIPT',
                    referenceId: createdReceipt.id,
                    movedById: actorId,
                  },
                });
              }
            } else {
              await tx.goodsReceiptLine.create({
                data: {
                  goodsReceiptId: createdReceipt.id,
                  purchaseOrderItemId: poItem.id,
                  productId: poItem.productId,
                  quantity: line.quantity,
                },
              });

              await tx.stockMovement.create({
                data: {
                  productId: poItem.productId,
                  warehouseId: po.warehouseId,
                  toLocationId: po.warehouse.defaultLocation!.id,
                  movementType: MovementType.INBOUND,
                  quantity: line.quantity,
                  referenceType: 'GOODS_RECEIPT',
                  referenceId: createdReceipt.id,
                },
              });
            }
          }

          const updatedItems = await tx.purchaseOrderItem.findMany({
            where: { purchaseOrderId },
          });

          const fullyReceived = updatedItems.every(
            (item) => item.quantityReceived >= item.quantityOrdered,
          );

          const nextStatus = fullyReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED';

          this.stateMachineService.assertTransitionAllowed(
            'PURCHASE_ORDER',
            po.status,
            nextStatus,
          );

          await tx.purchaseOrder.update({
            where: { id: purchaseOrderId },
            data: {
              status: nextStatus,
            },
          });

          await this.stateMachineService.enforceAndRecord({
            entityType: 'PURCHASE_ORDER',
            entityId: purchaseOrderId,
            fromState: po.status,
            toState: nextStatus,
            triggerAction: 'RECEIVE_PURCHASE_ORDER',
            actorId,
            tx,
            metadata: {
              lineCount: dto.lines.length,
              goodsReceiptId: createdReceipt.id,
            } as Prisma.InputJsonValue,
          });

          return tx.goodsReceipt.findUnique({
            where: { id: createdReceipt.id },
            include: { lines: true },
          });
        });

        await this.auditService.log({
          actorId,
          action: 'RECEIVE_PURCHASE_ORDER',
          entityName: 'PurchaseOrder',
          entityId: purchaseOrderId,
          afterData: receipt,
          metadata: { lineCount: dto.lines.length },
        });

        await this.kpiSnapshotsService.refreshGlobal();

        return receipt;
      },
    });
  }

  async listReorderRecommendations() {
    const horizonDays = 14;
    const lookbackDays = 30;
    const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);

    const [balances, movements, rules, repairReports] = await Promise.all([
      this.prisma.inventoryBalance.findMany({
        include: {
          product: true,
          location: true,
        },
      }),
      this.prisma.stockMovement.findMany({
        where: {
          movedAt: { gte: since },
          movementType: {
            in: ['INSTALLATION', 'RETURN', 'TRANSFER', 'RESERVE'],
          },
        },
      }),
      this.prisma.stockReorderRule.findMany(),
      this.prisma.workOrderCloseReport.findMany({
        where: {
          workOrder: {
            status: 'COMPLETED',
            completedAt: { gte: since },
          },
        },
        include: {
          workOrder: {
            select: {
              id: true,
              completedAt: true,
            },
          },
        },
      }),
    ]);

    const movementByProductAndLocation = new Map<string, number>();
    for (const movement of movements) {
      const locationId = movement.fromLocationId ?? movement.toLocationId;
      if (!locationId) {
        continue;
      }

      const key = `${movement.productId}:${locationId}`;
      movementByProductAndLocation.set(
        key,
        (movementByProductAndLocation.get(key) ?? 0) + movement.quantity,
      );
    }

    const failurePartsUsage = new Map<string, number>();
    for (const report of repairReports) {
      if (!report.partsUsed || !Array.isArray(report.partsUsed)) {
        continue;
      }

      for (const part of report.partsUsed as Array<Record<string, unknown>>) {
        const productId =
          typeof part.productId === 'string' ? part.productId : undefined;
        const quantityRaw = part.quantity;
        const quantity =
          typeof quantityRaw === 'number'
            ? quantityRaw
            : typeof quantityRaw === 'string'
              ? Number(quantityRaw)
              : 0;

        if (!productId || !Number.isFinite(quantity) || quantity <= 0) {
          continue;
        }

        failurePartsUsage.set(productId, (failurePartsUsage.get(productId) ?? 0) + quantity);
      }
    }

    const ruleMap = new Map<string, number>();
    for (const rule of rules) {
      ruleMap.set(`${rule.productId}:${rule.locationId}`, rule.threshold);
    }

    return balances
      .map((balance) => {
        const key = `${balance.productId}:${balance.locationId}`;
        const consumedRecent = movementByProductAndLocation.get(key) ?? 0;
        const failureUsageRecent = failurePartsUsage.get(balance.productId) ?? 0;
        const minThreshold = ruleMap.get(key) ?? balance.product.reorderPoint;

        const dailyRate = (consumedRecent + failureUsageRecent) / lookbackDays;
        const predictedForHorizon = Math.ceil(dailyRate * horizonDays);

        const targetStock = Math.max(minThreshold, predictedForHorizon);
        const available = balance.quantityOnHand - balance.quantityReserved;
        const recommendedQuantity = Math.max(0, targetStock - available);

        const score =
          consumedRecent > 0 || failureUsageRecent > 0
            ? Math.min(1, (consumedRecent + failureUsageRecent) / Math.max(1, minThreshold * 2))
            : 0;

        return {
          productId: balance.productId,
          locationId: balance.locationId,
          product: balance.product,
          location: balance.location,
          available,
          minThreshold,
          consumedRecent,
          failureUsageRecent,
          predictedForHorizon,
          recommendedQuantity,
          confidenceScore: Number(score.toFixed(2)),
          rationale: `min=${minThreshold}, recent-consumption=${consumedRecent}, failures=${failureUsageRecent}, horizon=${horizonDays}d`,
        };
      })
      .filter((entry) => entry.recommendedQuantity > 0)
      .sort((a, b) => b.recommendedQuantity - a.recommendedQuantity);
  }

  async listPurchaseOrders() {
    return this.prisma.purchaseOrder.findMany({
      include: {
        supplier: true,
        warehouse: true,
        items: { include: { product: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async cancelPurchaseOrder(purchaseOrderId: string, actorId: string) {
    const po = await this.prisma.purchaseOrder.findUnique({ where: { id: purchaseOrderId } });
    if (!po) {
      throw new NotFoundException(`Purchase order ${purchaseOrderId} not found`);
    }

    this.stateMachineService.assertTransitionAllowed('PURCHASE_ORDER', po.status, 'CANCELLED');

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.purchaseOrder.update({
        where: { id: purchaseOrderId },
        data: { status: 'CANCELLED' },
        include: {
          supplier: true,
          warehouse: true,
          items: { include: { product: true } },
        },
      });

      await this.stateMachineService.enforceAndRecord({
        entityType: 'PURCHASE_ORDER',
        entityId: purchaseOrderId,
        fromState: po.status,
        toState: 'CANCELLED',
        triggerAction: 'CANCEL_PURCHASE_ORDER',
        actorId,
        tx,
      });

      return next;
    });

    await this.auditService.log({
      actorId,
      action: 'CANCEL_PURCHASE_ORDER',
      entityName: 'PurchaseOrder',
      entityId: purchaseOrderId,
      beforeData: po,
      afterData: updated,
    });

    return updated;
  }
}
