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
  StockAlertStatus,
  StockLocation,
  StockLocationType,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { DocumentNumberService } from '../common/services/document-number.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { AuthUser } from '../common/types/auth-user';
import { DomainFiltersService } from '../domain-filters/domain-filters.service';
import { PrismaService } from '../prisma/prisma.service';
import { RecordAccessService } from '../access-control/record-access.service';
import { StateMachineService } from '../state-machine/state-machine.service';
import { KpiSnapshotsService } from '../kpi-snapshots/kpi-snapshots.service';
import { CreateProductDto } from './dto/create-product.dto';
import { CreateStockLocationDto } from './dto/create-stock-location.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { CreateWarehouseDto } from './dto/create-warehouse.dto';
import { ReserveStockDto } from './dto/reserve-stock.dto';
import { ReturnSerialDto } from './dto/return-serial.dto';
import { StockAdjustmentDto } from './dto/stock-adjustment.dto';
import { UpsertReorderRuleDto } from './dto/upsert-reorder-rule.dto';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly documentNumberService: DocumentNumberService,
    private readonly idempotencyService: IdempotencyService,
    private readonly stateMachineService: StateMachineService,
    private readonly domainFiltersService: DomainFiltersService,
    private readonly recordAccessService: RecordAccessService,
    private readonly kpiSnapshotsService: KpiSnapshotsService,
  ) {}

  private async getWarehouseDefaultLocation(
    warehouseId: string,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const warehouse = await tx.warehouse.findUnique({
      where: { id: warehouseId },
      include: {
        defaultLocation: true,
      },
    });

    if (!warehouse || !warehouse.defaultLocation) {
      throw new NotFoundException('Warehouse or default stock location not found');
    }

    return { warehouse, location: warehouse.defaultLocation };
  }

  private async resolveSourceLocation(
    dto: ReserveStockDto,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<StockLocation> {
    if (dto.sourceLocationId) {
      const location = await tx.stockLocation.findUnique({
        where: { id: dto.sourceLocationId },
      });

      if (!location || !location.active) {
        throw new NotFoundException('Source stock location not found or inactive');
      }

      return location;
    }

    if (!dto.warehouseId) {
      throw new BadRequestException('Provide warehouseId or sourceLocationId');
    }

    const { location } = await this.getWarehouseDefaultLocation(dto.warehouseId, tx);
    return location;
  }

  private async evaluateLowStock(
    tx: Prisma.TransactionClient,
    productId: string,
    locationId: string,
  ) {
    const [balance, product, rule] = await Promise.all([
      tx.inventoryBalance.findUnique({
        where: {
          productId_locationId: {
            productId,
            locationId,
          },
        },
      }),
      tx.product.findUnique({ where: { id: productId } }),
      tx.stockReorderRule.findUnique({
        where: {
          productId_locationId: {
            productId,
            locationId,
          },
        },
      }),
    ]);

    if (!product || !balance) {
      return;
    }

    const threshold = rule?.threshold ?? product.reorderPoint;
    const available = balance.quantityOnHand - balance.quantityReserved;

    const existingOpen = await tx.stockAlert.findFirst({
      where: {
        productId,
        locationId,
        status: StockAlertStatus.OPEN,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (available < threshold) {
      if (existingOpen) {
        await tx.stockAlert.update({
          where: { id: existingOpen.id },
          data: {
            availableQuantity: available,
            threshold,
            message: `Available stock ${available} below threshold ${threshold}`,
          },
        });
        return;
      }

      await tx.stockAlert.create({
        data: {
          productId,
          locationId,
          threshold,
          availableQuantity: available,
          status: StockAlertStatus.OPEN,
          message: `Available stock ${available} below threshold ${threshold}`,
        },
      });

      return;
    }

    await tx.stockAlert.updateMany({
      where: {
        productId,
        locationId,
        status: StockAlertStatus.OPEN,
      },
      data: {
        status: StockAlertStatus.RESOLVED,
      },
    });
  }

  async createProduct(dto: CreateProductDto, actorId: string) {
    const product = await this.prisma.product.create({
      data: {
        sku: dto.sku,
        name: dto.name,
        description: dto.description,
        category: dto.category,
        unitOfMeasure: dto.unitOfMeasure,
        requiresSerial: dto.requiresSerial ?? false,
        reorderPoint: dto.reorderPoint ?? 0,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_PRODUCT',
      entityName: 'Product',
      entityId: product.id,
      afterData: product,
    });

    return product;
  }

  async createWarehouse(dto: CreateWarehouseDto, actorId: string) {
    const warehouse = await this.prisma.$transaction(async (tx) => {
      const createdWarehouse = await tx.warehouse.create({
        data: {
          code: dto.code,
          name: dto.name,
          location: dto.location,
        },
      });

      await tx.stockLocation.create({
        data: {
          code: `WH-${dto.code}`,
          name: `${dto.name} Stock`,
          type: StockLocationType.WAREHOUSE,
          warehouseId: createdWarehouse.id,
        },
      });

      return createdWarehouse;
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_WAREHOUSE',
      entityName: 'Warehouse',
      entityId: warehouse.id,
      afterData: warehouse,
    });

    return warehouse;
  }

  async createStockLocation(dto: CreateStockLocationDto, actorId: string) {
    if (dto.type === StockLocationType.WAREHOUSE && !dto.warehouseId) {
      throw new BadRequestException('warehouseId is required for WAREHOUSE locations');
    }

    if (dto.type === StockLocationType.TECHNICIAN_VAN && !dto.technicianUserId) {
      throw new BadRequestException(
        'technicianUserId is required for TECHNICIAN_VAN locations',
      );
    }

    if (dto.warehouseId) {
      await this.prisma.warehouse.findUniqueOrThrow({
        where: { id: dto.warehouseId },
      });
    }

    if (dto.technicianUserId) {
      const technician = await this.prisma.technicianProfile.findUnique({
        where: { userId: dto.technicianUserId },
      });

      if (!technician) {
        throw new BadRequestException('technicianUserId must reference a technician profile');
      }
    }

    const location = await this.prisma.stockLocation.create({
      data: {
        code: dto.code,
        name: dto.name,
        type: dto.type,
        warehouseId: dto.warehouseId,
        technicianUserId: dto.technicianUserId,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_STOCK_LOCATION',
      entityName: 'StockLocation',
      entityId: location.id,
      afterData: location,
    });

    return location;
  }

  async listStockLocations() {
    return this.prisma.stockLocation.findMany({
      include: {
        warehouse: true,
        technician: true,
      },
      orderBy: [{ type: 'asc' }, { code: 'asc' }],
    });
  }

  async upsertReorderRule(dto: UpsertReorderRuleDto, actorId: string) {
    await this.prisma.product.findUniqueOrThrow({ where: { id: dto.productId } });
    await this.prisma.stockLocation.findUniqueOrThrow({ where: { id: dto.locationId } });

    const rule = await this.prisma.stockReorderRule.upsert({
      where: {
        productId_locationId: {
          productId: dto.productId,
          locationId: dto.locationId,
        },
      },
      create: {
        productId: dto.productId,
        locationId: dto.locationId,
        threshold: dto.threshold,
      },
      update: {
        threshold: dto.threshold,
      },
    });

    await this.prisma.$transaction(async (tx) => {
      await this.evaluateLowStock(tx, dto.productId, dto.locationId);
    });

    await this.auditService.log({
      actorId,
      action: 'UPSERT_REORDER_RULE',
      entityName: 'StockReorderRule',
      entityId: rule.id,
      afterData: rule,
    });

    return rule;
  }

  async adjustInboundStock(dto: StockAdjustmentDto, actorId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    const { warehouse, location } = await this.getWarehouseDefaultLocation(dto.warehouseId);

    if (!product || !warehouse) {
      throw new NotFoundException('Product or warehouse not found');
    }

    if (product.requiresSerial) {
      if (!dto.serialNumbers || dto.serialNumbers.length !== dto.quantity) {
        throw new BadRequestException(
          'Serialized products require serialNumbers with exact quantity length',
        );
      }

      const duplicateSerials =
        dto.serialNumbers.length !== new Set(dto.serialNumbers).size;
      if (duplicateSerials) {
        throw new BadRequestException('Duplicate serial numbers in request');
      }
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const balance = await tx.inventoryBalance.upsert({
        where: {
          productId_locationId: {
            productId: dto.productId,
            locationId: location.id,
          },
        },
        create: {
          productId: dto.productId,
          warehouseId: warehouse.id,
          locationId: location.id,
          quantityOnHand: dto.quantity,
          quantityReserved: 0,
        },
        update: {
          quantityOnHand: { increment: dto.quantity },
          warehouseId: warehouse.id,
        },
      });

      if (product.requiresSerial && dto.serialNumbers?.length) {
        for (const serial of dto.serialNumbers) {
          const serialUnit = await tx.serialUnit.create({
            data: {
              productId: dto.productId,
              warehouseId: warehouse.id,
              currentLocationId: location.id,
              serialNumber: serial,
              status: SerialStatus.IN_STOCK,
            },
          });

          await tx.serialLocationHistory.create({
            data: {
              serialUnitId: serialUnit.id,
              fromLocationId: null,
              toLocationId: location.id,
              eventType: SerialLocationEventType.RECEIPT,
              referenceType: 'STOCK_ADJUSTMENT',
              referenceId: actorId,
              movedById: actorId,
              notes: dto.reason,
            },
          });
        }
      }

      const movement = await tx.stockMovement.create({
        data: {
          productId: dto.productId,
          warehouseId: warehouse.id,
          toLocationId: location.id,
          movementType: MovementType.INBOUND,
          quantity: dto.quantity,
          referenceType: 'STOCK_ADJUSTMENT',
          referenceId: actorId,
        },
      });

      await this.evaluateLowStock(tx, dto.productId, location.id);

      return { balance, movement };
    });

    await this.auditService.log({
      actorId,
      action: 'INBOUND_STOCK_ADJUSTMENT',
      entityName: 'InventoryBalance',
      entityId: `${dto.productId}:${location.id}`,
      afterData: result,
      metadata: { reason: dto.reason },
    });

    return result;
  }

  async reserveStockForSalesOrder(
    salesOrderId: string,
    dto: ReserveStockDto,
    actorId: string,
    idempotencyKey?: string,
  ) {
    return this.idempotencyService.execute({
      scope: `reserve-stock:${salesOrderId}`,
      key: idempotencyKey,
      actorId,
      payload: dto,
      execute: async () => {
        const salesOrder = await this.prisma.salesOrder.findUnique({
          where: { id: salesOrderId },
          include: {
            items: { include: { product: true } },
          },
        });

        if (!salesOrder) {
          throw new NotFoundException(`Sales order ${salesOrderId} not found`);
        }

        if (!['CONFIRMED', 'RESERVED'].includes(salesOrder.status)) {
          throw new BadRequestException(
            `Sales order must be CONFIRMED/RESERVED to reserve stock. Current: ${salesOrder.status}`,
          );
        }

        const reservation = await this.prisma.$transaction(async (tx) => {
          const sourceLocation = await this.resolveSourceLocation(dto, tx);

          const linesToCreate: Prisma.StockReservationLineCreateWithoutReservationInput[] = [];
          const movementOps: Prisma.PrismaPromise<unknown>[] = [];
          const touchedProducts = new Set<string>();

          for (const item of salesOrder.items) {
            const outstanding = item.quantityOrdered - item.quantityReserved;
            if (outstanding <= 0) {
              continue;
            }

            const reserveUpdate = await tx.inventoryBalance.updateMany({
              where: {
                productId: item.productId,
                locationId: sourceLocation.id,
                quantityOnHand: { gte: outstanding },
                quantityReserved: {
                  lte: Number.MAX_SAFE_INTEGER - outstanding,
                },
              },
              data: {
                quantityReserved: { increment: outstanding },
              },
            });

            if (reserveUpdate.count === 0) {
              throw new BadRequestException(
                `Insufficient available stock for SKU ${item.product.sku}`,
              );
            }

            const refreshed = await tx.inventoryBalance.findUnique({
              where: {
                productId_locationId: {
                  productId: item.productId,
                  locationId: sourceLocation.id,
                },
              },
            });

            if (!refreshed || refreshed.quantityOnHand - refreshed.quantityReserved < 0) {
              throw new BadRequestException(
                `Insufficient available stock for SKU ${item.product.sku}`,
              );
            }

            if (item.product.requiresSerial) {
              const serialUnits = await tx.serialUnit.findMany({
                where: {
                  productId: item.productId,
                  currentLocationId: sourceLocation.id,
                  status: SerialStatus.IN_STOCK,
                },
                orderBy: { createdAt: 'asc' },
                take: outstanding,
              });

              if (serialUnits.length < outstanding) {
                throw new BadRequestException(
                  `Insufficient serial units for SKU ${item.product.sku}. Required ${outstanding}, found ${serialUnits.length}`,
                );
              }

              for (const serial of serialUnits) {
                const update = await tx.serialUnit.updateMany({
                  where: {
                    id: serial.id,
                    status: SerialStatus.IN_STOCK,
                    currentLocationId: sourceLocation.id,
                  },
                  data: {
                    status: SerialStatus.RESERVED,
                    salesOrderItemId: item.id,
                  },
                });

                if (update.count === 0) {
                  throw new BadRequestException(
                    `Serial ${serial.serialNumber} is no longer available`,
                  );
                }

                linesToCreate.push({
                  salesOrderItem: { connect: { id: item.id } },
                  product: { connect: { id: item.productId } },
                  quantity: 1,
                  serialUnit: { connect: { id: serial.id } },
                });

                movementOps.push(
                  tx.stockMovement.create({
                    data: {
                      productId: item.productId,
                      warehouseId: sourceLocation.warehouseId,
                      fromLocationId: sourceLocation.id,
                      toLocationId: sourceLocation.id,
                      movementType: MovementType.RESERVE,
                      quantity: 1,
                      referenceType: 'SALES_ORDER',
                      referenceId: salesOrderId,
                      serialUnitId: serial.id,
                    },
                  }),
                );

                movementOps.push(
                  tx.serialLocationHistory.create({
                    data: {
                      serialUnitId: serial.id,
                      fromLocationId: sourceLocation.id,
                      toLocationId: sourceLocation.id,
                      eventType: SerialLocationEventType.RESERVATION,
                      referenceType: 'SALES_ORDER',
                      referenceId: salesOrderId,
                      movedById: actorId,
                    },
                  }),
                );
              }
            } else {
              linesToCreate.push({
                salesOrderItem: { connect: { id: item.id } },
                product: { connect: { id: item.productId } },
                quantity: outstanding,
              });

              movementOps.push(
                tx.stockMovement.create({
                  data: {
                    productId: item.productId,
                    warehouseId: sourceLocation.warehouseId,
                    fromLocationId: sourceLocation.id,
                    toLocationId: sourceLocation.id,
                    movementType: MovementType.RESERVE,
                    quantity: outstanding,
                    referenceType: 'SALES_ORDER',
                    referenceId: salesOrderId,
                  },
                }),
              );
            }

            await tx.salesOrderItem.update({
              where: { id: item.id },
              data: { quantityReserved: { increment: outstanding } },
            });

            touchedProducts.add(item.productId);
          }

          if (linesToCreate.length === 0) {
            throw new BadRequestException('No outstanding quantities to reserve');
          }

          const createdReservation = await tx.stockReservation.create({
            data: {
              salesOrderId,
              sourceLocationId: sourceLocation.id,
              warehouseId: sourceLocation.warehouseId,
              status: 'ACTIVE',
              createdById: actorId,
              lines: {
                create: linesToCreate,
              },
            },
            include: {
              sourceLocation: true,
              lines: { include: { serialUnit: true, product: true } },
            },
          });

          if (salesOrder.status !== 'RESERVED') {
            this.stateMachineService.assertTransitionAllowed(
              'SALES_ORDER',
              salesOrder.status,
              'RESERVED',
            );
          }

          await tx.salesOrder.update({
            where: { id: salesOrderId },
            data: { status: 'RESERVED' },
          });

          if (salesOrder.status !== 'RESERVED') {
            await this.stateMachineService.enforceAndRecord({
              entityType: 'SALES_ORDER',
              entityId: salesOrderId,
              fromState: salesOrder.status,
              toState: 'RESERVED',
              triggerAction: 'RESERVE_STOCK',
              actorId,
              tx,
              metadata: {
                reservationLineCount: linesToCreate.length,
                sourceLocationId: sourceLocation.id,
              } as Prisma.InputJsonValue,
            });
          }

          await Promise.all(movementOps);

          for (const productId of touchedProducts) {
            await this.evaluateLowStock(tx, productId, sourceLocation.id);
          }

          return createdReservation;
        });

        await this.auditService.log({
          actorId,
          action: 'RESERVE_STOCK',
          entityName: 'StockReservation',
          entityId: reservation.id,
          afterData: reservation,
          metadata: {
            salesOrderId,
            sourceLocationId: reservation.sourceLocationId,
          },
        });

        await this.kpiSnapshotsService.refreshGlobal();

        return reservation;
      },
    });
  }

  async createTransfer(dto: CreateTransferDto, actorId: string, idempotencyKey?: string) {
    if (dto.fromLocationId === dto.toLocationId) {
      throw new BadRequestException('Source and destination locations must differ');
    }

    return this.idempotencyService.execute({
      scope: `stock-transfer:${dto.fromLocationId}:${dto.toLocationId}`,
      key: idempotencyKey,
      actorId,
      payload: dto,
      execute: async () => {
        const transfer = await this.prisma.$transaction(async (tx) => {
          const [fromLocation, toLocation] = await Promise.all([
            tx.stockLocation.findUnique({ where: { id: dto.fromLocationId } }),
            tx.stockLocation.findUnique({ where: { id: dto.toLocationId } }),
          ]);

          if (!fromLocation || !toLocation) {
            throw new NotFoundException('Transfer location not found');
          }

          const transferNumber = await this.documentNumberService.next('TRF', tx);
          const touchedProducts = new Set<string>();

          const transferRecord = await tx.inventoryTransfer.create({
            data: {
              transferNumber,
              fromLocationId: fromLocation.id,
              toLocationId: toLocation.id,
              notes: dto.notes,
              createdById: actorId,
            },
          });

          for (const line of dto.lines) {
            const product = await tx.product.findUnique({
              where: { id: line.productId },
            });

            if (!product) {
              throw new NotFoundException(`Product ${line.productId} not found`);
            }

            if (product.requiresSerial) {
              if (!line.serialUnitIds || line.serialUnitIds.length !== line.quantity) {
                throw new BadRequestException(
                  `Serialized product ${product.sku} requires serialUnitIds length equal to quantity`,
                );
              }
            }

            const fromBalance = await tx.inventoryBalance.findUnique({
              where: {
                productId_locationId: {
                  productId: line.productId,
                  locationId: fromLocation.id,
                },
              },
            });

            if (!fromBalance || fromBalance.quantityOnHand - fromBalance.quantityReserved < line.quantity) {
              throw new BadRequestException(
                `Insufficient available stock at source for product ${product.sku}`,
              );
            }

            await tx.inventoryBalance.update({
              where: {
                productId_locationId: {
                  productId: line.productId,
                  locationId: fromLocation.id,
                },
              },
              data: {
                quantityOnHand: { decrement: line.quantity },
              },
            });

            await tx.inventoryBalance.upsert({
              where: {
                productId_locationId: {
                  productId: line.productId,
                  locationId: toLocation.id,
                },
              },
              create: {
                productId: line.productId,
                locationId: toLocation.id,
                warehouseId: toLocation.warehouseId,
                quantityOnHand: line.quantity,
                quantityReserved: 0,
              },
              update: {
                quantityOnHand: { increment: line.quantity },
                warehouseId: toLocation.warehouseId,
              },
            });

            if (product.requiresSerial) {
              const serials = await tx.serialUnit.findMany({
                where: {
                  id: { in: line.serialUnitIds },
                  productId: line.productId,
                  currentLocationId: fromLocation.id,
                  status: SerialStatus.IN_STOCK,
                },
              });

              if (serials.length !== line.quantity) {
                throw new BadRequestException(
                  `Not all serial units are available at source for product ${product.sku}`,
                );
              }

              for (const serial of serials) {
                await tx.serialUnit.update({
                  where: { id: serial.id },
                  data: {
                    currentLocationId: toLocation.id,
                    warehouseId: toLocation.warehouseId,
                  },
                });

                await tx.inventoryTransferLine.create({
                  data: {
                    transferId: transferRecord.id,
                    productId: line.productId,
                    quantity: 1,
                    serialUnitId: serial.id,
                  },
                });

                await tx.stockMovement.create({
                  data: {
                    productId: line.productId,
                    warehouseId: fromLocation.warehouseId,
                    fromLocationId: fromLocation.id,
                    toLocationId: toLocation.id,
                    movementType: MovementType.TRANSFER,
                    quantity: 1,
                    referenceType: 'INVENTORY_TRANSFER',
                    referenceId: transferRecord.id,
                    serialUnitId: serial.id,
                  },
                });

                await tx.serialLocationHistory.create({
                  data: {
                    serialUnitId: serial.id,
                    fromLocationId: fromLocation.id,
                    toLocationId: toLocation.id,
                    eventType: SerialLocationEventType.TRANSFER,
                    referenceType: 'INVENTORY_TRANSFER',
                    referenceId: transferRecord.id,
                    movedById: actorId,
                    notes: dto.notes,
                  },
                });
              }
            } else {
              await tx.inventoryTransferLine.create({
                data: {
                  transferId: transferRecord.id,
                  productId: line.productId,
                  quantity: line.quantity,
                },
              });

              await tx.stockMovement.create({
                data: {
                  productId: line.productId,
                  warehouseId: fromLocation.warehouseId,
                  fromLocationId: fromLocation.id,
                  toLocationId: toLocation.id,
                  movementType: MovementType.TRANSFER,
                  quantity: line.quantity,
                  referenceType: 'INVENTORY_TRANSFER',
                  referenceId: transferRecord.id,
                },
              });
            }

            touchedProducts.add(line.productId);
          }

          for (const productId of touchedProducts) {
            await this.evaluateLowStock(tx, productId, fromLocation.id);
            await this.evaluateLowStock(tx, productId, toLocation.id);
          }

          return tx.inventoryTransfer.findUniqueOrThrow({
            where: { id: transferRecord.id },
            include: {
              fromLocation: true,
              toLocation: true,
              lines: {
                include: {
                  product: true,
                  serialUnit: true,
                },
              },
            },
          });
        });

        await this.auditService.log({
          actorId,
          action: 'CREATE_STOCK_TRANSFER',
          entityName: 'InventoryTransfer',
          entityId: transfer.id,
          afterData: transfer,
        });

        await this.kpiSnapshotsService.refreshGlobal();

        return transfer;
      },
    });
  }

  async returnSerial(serialUnitId: string, dto: ReturnSerialDto, actorId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const [serial, targetLocation] = await Promise.all([
        tx.serialUnit.findUnique({ where: { id: serialUnitId } }),
        tx.stockLocation.findUnique({ where: { id: dto.targetLocationId } }),
      ]);

      if (!serial) {
        throw new NotFoundException(`Serial unit ${serialUnitId} not found`);
      }

      if (!targetLocation) {
        throw new NotFoundException(`Target location ${dto.targetLocationId} not found`);
      }

      if (!['INSTALLED', 'RETURNED'].includes(serial.status)) {
        throw new BadRequestException('Only installed/returned serials can be returned to stock');
      }

      await tx.serialUnit.update({
        where: { id: serial.id },
        data: {
          status: SerialStatus.RETURNED,
          currentLocationId: targetLocation.id,
          warehouseId: targetLocation.warehouseId,
          salesOrderItemId: null,
        },
      });

      const balance = await tx.inventoryBalance.upsert({
        where: {
          productId_locationId: {
            productId: serial.productId,
            locationId: targetLocation.id,
          },
        },
        create: {
          productId: serial.productId,
          locationId: targetLocation.id,
          warehouseId: targetLocation.warehouseId,
          quantityOnHand: 1,
          quantityReserved: 0,
        },
        update: {
          quantityOnHand: { increment: 1 },
          warehouseId: targetLocation.warehouseId,
        },
      });

      await tx.stockMovement.create({
        data: {
          productId: serial.productId,
          warehouseId: targetLocation.warehouseId,
          fromLocationId: null,
          toLocationId: targetLocation.id,
          movementType: MovementType.RETURN,
          quantity: 1,
          referenceType: 'SERIAL_RETURN',
          referenceId: serial.id,
          serialUnitId: serial.id,
        },
      });

      await tx.serialLocationHistory.create({
        data: {
          serialUnitId: serial.id,
          fromLocationId: null,
          toLocationId: targetLocation.id,
          eventType: SerialLocationEventType.RETURN,
          referenceType: 'SERIAL_RETURN',
          referenceId: serial.id,
          movedById: actorId,
          notes: dto.reason,
        },
      });

      await this.evaluateLowStock(tx, serial.productId, targetLocation.id);

      return { serialUnitId: serial.id, targetLocationId: targetLocation.id, balance };
    });

    await this.auditService.log({
      actorId,
      action: 'RETURN_SERIAL_TO_STOCK',
      entityName: 'SerialUnit',
      entityId: serialUnitId,
      afterData: result,
      metadata: { reason: dto.reason },
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return result;
  }

  async listSerialUnits(locationId: string, productId: string) {
    return this.prisma.serialUnit.findMany({
      where: {
        currentLocationId: locationId,
        productId,
        status: SerialStatus.IN_STOCK,
      },
      orderBy: { serialNumber: 'asc' },
    });
  }

  async listBalances(
    user: AuthUser,
    options?: { filterId?: string; domain?: string },
  ) {
    const domainWhere = await this.domainFiltersService.resolveWhere('INVENTORY_BALANCE', {
      user,
      filterId: options?.filterId,
      inlineDomain: options?.domain,
    });

    const accessWhere = this.recordAccessService.inventoryBalanceWhere(user);

    const where =
      domainWhere && accessWhere
        ? ({ AND: [domainWhere, accessWhere] } as Record<string, unknown>)
        : domainWhere ?? accessWhere;

    return this.prisma.inventoryBalance.findMany({
      where,
      include: {
        product: true,
        warehouse: true,
        location: true,
      },
      orderBy: [{ locationId: 'asc' }, { productId: 'asc' }],
    });
  }

  async listAlerts(status?: StockAlertStatus) {
    return this.prisma.stockAlert.findMany({
      where: status ? { status } : undefined,
      include: {
        product: true,
        location: true,
        acknowledgedBy: true,
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async acknowledgeAlert(alertId: string, actorId: string, note?: string) {
    const alert = await this.prisma.stockAlert.findUnique({ where: { id: alertId } });

    if (!alert) {
      throw new NotFoundException(`Stock alert ${alertId} not found`);
    }

    if (alert.status !== StockAlertStatus.OPEN) {
      throw new BadRequestException('Only OPEN alerts can be acknowledged');
    }

    const updated = await this.prisma.stockAlert.update({
      where: { id: alertId },
      data: {
        status: StockAlertStatus.ACKNOWLEDGED,
        acknowledgedById: actorId,
        acknowledgedAt: new Date(),
        message: note ? `${alert.message ?? ''} | Ack: ${note}` : alert.message,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'ACK_STOCK_ALERT',
      entityName: 'StockAlert',
      entityId: alertId,
      beforeData: alert,
      afterData: updated,
      metadata: note ? { note } : undefined,
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return updated;
  }
}
