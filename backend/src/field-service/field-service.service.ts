import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AssetEventType, Prisma, ServiceContractStatus, StockLocationType, WorkOrderStatus } from '@prisma/client';
import { RecordAccessService } from '../access-control/record-access.service';
import { AuditService } from '../audit/audit.service';
import { DocumentNumberService } from '../common/services/document-number.service';
import { AuthUser } from '../common/types/auth-user';
import { DomainFiltersService } from '../domain-filters/domain-filters.service';
import { KpiSnapshotsService } from '../kpi-snapshots/kpi-snapshots.service';
import { PrismaService } from '../prisma/prisma.service';
import { StateMachineService } from '../state-machine/state-machine.service';
import { AssignTechnicianDto } from './dto/assign-technician.dto';
import { CompleteWorkOrderDto } from './dto/complete-work-order.dto';
import { CreateServiceContractDto } from './dto/create-service-contract.dto';
import { CreateTechnicianDto } from './dto/create-technician.dto';
import { CreateWorkOrderDto } from './dto/create-work-order.dto';

@Injectable()
export class FieldServiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly documentNumberService: DocumentNumberService,
    private readonly stateMachineService: StateMachineService,
    private readonly domainFiltersService: DomainFiltersService,
    private readonly recordAccessService: RecordAccessService,
    private readonly kpiSnapshotsService: KpiSnapshotsService,
  ) {}

  private async validateContext(dto: CreateWorkOrderDto) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
    });

    if (!customer) {
      throw new NotFoundException(`Customer ${dto.customerId} not found`);
    }

    if (dto.siteId) {
      const site = await this.prisma.customerSite.findUnique({
        where: { id: dto.siteId },
      });
      if (!site || site.customerId !== dto.customerId) {
        throw new BadRequestException('Site must belong to the same customer');
      }
    }

    if (dto.type === 'INSTALLATION' && !dto.salesOrderId) {
      throw new BadRequestException('INSTALLATION work order requires salesOrderId');
    }

    if (dto.salesOrderId) {
      const order = await this.prisma.salesOrder.findUnique({
        where: { id: dto.salesOrderId },
      });
      if (!order || order.customerId !== dto.customerId) {
        throw new BadRequestException('salesOrderId does not match customer context');
      }
    }

    if (dto.type === 'MAINTENANCE' && !dto.installedAssetId) {
      throw new BadRequestException('MAINTENANCE work order requires installedAssetId');
    }

    if (dto.installedAssetId) {
      const asset = await this.prisma.installedAsset.findUnique({
        where: { id: dto.installedAssetId },
      });
      if (!asset || asset.customerId !== dto.customerId) {
        throw new BadRequestException('installedAssetId does not match customer context');
      }
    }

    if (dto.serviceContractId) {
      const contract = await this.prisma.serviceContract.findUnique({
        where: { id: dto.serviceContractId },
      });

      if (!contract || contract.customerId !== dto.customerId) {
        throw new BadRequestException('serviceContractId does not match customer context');
      }

      if (dto.siteId && contract.siteId && contract.siteId !== dto.siteId) {
        throw new BadRequestException('serviceContractId site does not match work order site');
      }
    }
  }

  async createWorkOrder(dto: CreateWorkOrderDto, actorId: string) {
    await this.validateContext(dto);

    const workOrderNumber = await this.documentNumberService.next('WO');

    const serviceContractId =
      dto.serviceContractId ??
      (await this.resolveActiveServiceContractId(dto.customerId, dto.siteId));

    const workOrder = await this.prisma.workOrder.create({
      data: {
        workOrderNumber,
        type: dto.type,
        customerId: dto.customerId,
        siteId: dto.siteId,
        salesOrderId: dto.salesOrderId,
        installedAssetId: dto.installedAssetId,
        serviceContractId,
        status: WorkOrderStatus.OPEN,
        priority: dto.priority ?? 'MEDIUM',
        description: dto.description,
        scheduledStart: dto.scheduledStart ? new Date(dto.scheduledStart) : undefined,
        scheduledEnd: dto.scheduledEnd ? new Date(dto.scheduledEnd) : undefined,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_WORK_ORDER',
      entityName: 'WorkOrder',
      entityId: workOrder.id,
      afterData: workOrder,
      metadata: {
        serviceContractId,
      },
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return this.getWorkOrder(workOrder.id);
  }

  async createServiceContract(dto: CreateServiceContractDto, actorId: string) {
    await this.prisma.customer.findUniqueOrThrow({ where: { id: dto.customerId } });

    if (dto.siteId) {
      const site = await this.prisma.customerSite.findUnique({ where: { id: dto.siteId } });
      if (!site || site.customerId !== dto.customerId) {
        throw new BadRequestException('Service contract site must belong to the customer');
      }
    }

    const contract = await this.prisma.serviceContract.create({
      data: {
        contractNumber: dto.contractNumber,
        customerId: dto.customerId,
        siteId: dto.siteId,
        status: dto.status ?? ServiceContractStatus.ACTIVE,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        includedVisits: dto.includedVisits ?? 0,
      },
      include: {
        customer: true,
        site: true,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_SERVICE_CONTRACT',
      entityName: 'ServiceContract',
      entityId: contract.id,
      afterData: contract,
    });

    return contract;
  }

  async listServiceContracts(customerId?: string) {
    return this.prisma.serviceContract.findMany({
      where: customerId ? { customerId } : undefined,
      include: {
        customer: true,
        site: true,
        visits: {
          include: {
            workOrder: {
              select: {
                id: true,
                workOrderNumber: true,
                status: true,
              },
            },
          },
          orderBy: { consumedAt: 'desc' },
          take: 20,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async assignTechnician(
    workOrderId: string,
    dto: AssignTechnicianDto,
    actorId: string,
    actor?: AuthUser,
  ) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work order ${workOrderId} not found`);
    }

    if (actor) {
      this.recordAccessService.assertWorkOrderAccess(actor, {
        assignedTechnicianId: workOrder.assignedTechnicianId,
      });
    }

    this.stateMachineService.assertTransitionAllowed(
      'WORK_ORDER',
      workOrder.status,
      'ASSIGNED',
    );

    const technician = await this.prisma.technicianProfile.findUnique({
      where: { userId: dto.technicianUserId },
      include: { user: true },
    });

    if (!technician || !technician.user.active) {
      throw new BadRequestException('Technician user is invalid or inactive');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.workOrder.update({
        where: { id: workOrderId },
        data: {
          assignedTechnicianId: dto.technicianUserId,
          status: 'ASSIGNED',
        },
      });

      if (workOrder.status !== 'ASSIGNED') {
        await this.stateMachineService.enforceAndRecord({
          entityType: 'WORK_ORDER',
          entityId: workOrderId,
          fromState: workOrder.status,
          toState: 'ASSIGNED',
          triggerAction: 'ASSIGN_TECHNICIAN',
          actorId,
          tx,
          context: {
            assignedTechnicianId: dto.technicianUserId,
          },
        });
      }

      return next;
    });

    await this.auditService.log({
      actorId,
      action: 'ASSIGN_TECHNICIAN',
      entityName: 'WorkOrder',
      entityId: workOrderId,
      beforeData: workOrder,
      afterData: updated,
      metadata: { technicianUserId: dto.technicianUserId },
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return this.getWorkOrder(workOrderId, actor);
  }

  async startWorkOrder(workOrderId: string, actorId: string, actor?: AuthUser) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: {
        installedAsset: true,
        serviceContract: true,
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

    this.stateMachineService.assertTransitionAllowed(
      'WORK_ORDER',
      workOrder.status,
      'IN_PROGRESS',
      {
        actorId,
        actorRoles: actor?.roles,
        assignedTechnicianId: workOrder.assignedTechnicianId,
        enforceAssignee: Boolean(actor),
      },
    );

    const coverage = await this.resolveCoverage(workOrder);

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.workOrder.update({
        where: { id: workOrderId },
        data: { status: 'IN_PROGRESS' },
      });

      await this.stateMachineService.enforceAndRecord({
        entityType: 'WORK_ORDER',
        entityId: workOrderId,
        fromState: workOrder.status,
        toState: 'IN_PROGRESS',
        triggerAction: 'START_WORK_ORDER',
        actorId,
        tx,
        context: {
          actorRoles: actor?.roles,
          assignedTechnicianId: workOrder.assignedTechnicianId,
          enforceAssignee: Boolean(actor),
          coverage,
        },
      });

      return next;
    });

    await this.auditService.log({
      actorId,
      action: 'START_WORK_ORDER',
      entityName: 'WorkOrder',
      entityId: workOrderId,
      beforeData: workOrder,
      afterData: updated,
      metadata: {
        coverage,
      },
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return this.getWorkOrder(workOrderId, actor);
  }

  async completeMaintenanceOrRepair(
    workOrderId: string,
    dto: CompleteWorkOrderDto,
    actorId: string,
    actor?: AuthUser,
  ) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: {
        installedAsset: true,
        serviceContract: true,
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

    if (workOrder.type === 'INSTALLATION') {
      throw new BadRequestException(
        'INSTALLATION work orders must be closed via installation completion endpoint',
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

    const coverage = await this.resolveCoverage(workOrder);

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.workOrder.update({
        where: { id: workOrderId },
        data: {
          status: 'COMPLETED',
          completedById: actorId,
          completionNotes: dto.completionNotes,
          completedAt: new Date(),
        },
      });

      await this.stateMachineService.enforceAndRecord({
        entityType: 'WORK_ORDER',
        entityId: workOrderId,
        fromState: workOrder.status,
        toState: 'COMPLETED',
        triggerAction: 'COMPLETE_WORK_ORDER',
        actorId,
        tx,
        context: {
          actorRoles: actor?.roles,
          assignedTechnicianId: workOrder.assignedTechnicianId,
          enforceAssignee: Boolean(actor),
          coverage,
        },
        metadata: dto.completionNotes
          ? ({ completionNotes: dto.completionNotes } as { completionNotes: string })
          : undefined,
      });

      if (workOrder.installedAssetId) {
        await tx.assetHistoryEvent.create({
          data: {
            installedAssetId: workOrder.installedAssetId,
            workOrderId: workOrder.id,
            eventType:
              workOrder.type === 'MAINTENANCE'
                ? AssetEventType.MAINTENANCE
                : AssetEventType.REPAIR,
            notes: dto.completionNotes,
            performedById: actorId,
          },
        });
      }

      await this.upsertCloseReport(tx, workOrderId, dto);
      await this.consumeIncludedVisitIfEligible(tx, workOrderId, dto.completionNotes);

      return updated;
    });

    await this.auditService.log({
      actorId,
      action: 'COMPLETE_WORK_ORDER',
      entityName: 'WorkOrder',
      entityId: workOrderId,
      beforeData: workOrder,
      afterData: result,
      metadata: {
        coverage,
      },
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return this.getWorkOrder(workOrderId, actor);
  }

  async getWorkOrderCoverage(workOrderId: string, user?: AuthUser) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: {
        installedAsset: true,
        serviceContract: true,
      },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work order ${workOrderId} not found`);
    }

    if (user) {
      this.recordAccessService.assertWorkOrderAccess(user, {
        assignedTechnicianId: workOrder.assignedTechnicianId,
      });
    }

    return this.resolveCoverage(workOrder);
  }

  async getWorkOrder(workOrderId: string, user?: AuthUser) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: {
        customer: true,
        site: true,
        assignedTechnician: true,
        installedAsset: {
          include: {
            product: true,
          },
        },
        salesOrder: true,
        serviceContract: true,
        closeReport: true,
      },
    });

    if (!workOrder) {
      throw new NotFoundException(`Work order ${workOrderId} not found`);
    }

    if (user) {
      this.recordAccessService.assertWorkOrderAccess(user, {
        assignedTechnicianId: workOrder.assignedTechnicianId,
      });
    }

    return {
      ...workOrder,
      coverage: await this.resolveCoverage(workOrder),
    };
  }

  async listWorkOrders(
    user?: AuthUser,
    options?: { filterId?: string; domain?: string },
  ) {
    const domainWhere = user
      ? await this.domainFiltersService.resolveWhere('WORK_ORDER', {
          user,
          filterId: options?.filterId,
          inlineDomain: options?.domain,
        })
      : undefined;

    const accessWhere = user ? this.recordAccessService.workOrderWhere(user) : undefined;

    const where =
      domainWhere && accessWhere
        ? ({ AND: [domainWhere, accessWhere] } as Record<string, unknown>)
        : domainWhere ?? accessWhere;

    const workOrders = await this.prisma.workOrder.findMany({
      where,
      include: {
        customer: true,
        assignedTechnician: true,
        installedAsset: {
          include: {
            product: true,
          },
        },
        serviceContract: true,
        closeReport: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(
      workOrders.map(async (workOrder) => ({
        ...workOrder,
        coverage: await this.resolveCoverage(workOrder),
      })),
    );
  }

  private async resolveActiveServiceContractId(customerId: string, siteId?: string) {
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

    const contract = await this.prisma.serviceContract.findFirst({
      where: {
        customerId,
        siteId: null,
        status: 'ACTIVE',
        startDate: { lte: now },
        OR: [{ endDate: null }, { endDate: { gte: now } }],
      },
      orderBy: { startDate: 'desc' },
    });

    return contract?.id;
  }

  private async resolveCoverage(workOrder: {
    customerId: string;
    siteId: string | null;
    installedAsset: { warrantyUntil: Date | null } | null;
    serviceContract:
      | {
          id: string;
          contractNumber: string;
          includedVisits: number;
          consumedVisits: number;
          status: ServiceContractStatus;
          endDate: Date | null;
        }
      | null;
  }) {
    const now = new Date();
    const warrantyUntil = workOrder.installedAsset?.warrantyUntil ?? null;
    const warrantyActive = Boolean(warrantyUntil && warrantyUntil >= now);

    let activeContract = workOrder.serviceContract;

    if (!activeContract) {
      const fallbackContractId = await this.resolveActiveServiceContractId(
        workOrder.customerId,
        workOrder.siteId ?? undefined,
      );

      if (fallbackContractId) {
        activeContract = await this.prisma.serviceContract.findUnique({
          where: { id: fallbackContractId },
          select: {
            id: true,
            contractNumber: true,
            includedVisits: true,
            consumedVisits: true,
            status: true,
            endDate: true,
          },
        });
      }
    }

    return {
      warranty: {
        active: warrantyActive,
        until: warrantyUntil,
      },
      serviceContract: activeContract
        ? {
            id: activeContract.id,
            contractNumber: activeContract.contractNumber,
            status: activeContract.status,
            includedVisits: activeContract.includedVisits,
            consumedVisits: activeContract.consumedVisits,
            remainingVisits: Math.max(
              0,
              activeContract.includedVisits - activeContract.consumedVisits,
            ),
            endDate: activeContract.endDate,
          }
        : null,
      covered: warrantyActive || Boolean(activeContract),
    };
  }

  private async upsertCloseReport(
    tx: Prisma.TransactionClient,
    workOrderId: string,
    dto: CompleteWorkOrderDto,
  ) {
    const report = dto.closeReport;
    if (!report && !dto.completionNotes) {
      return;
    }

    await tx.workOrderCloseReport.upsert({
      where: { workOrderId },
      create: {
        workOrderId,
        summaryNotes: dto.completionNotes,
        checklist: (report?.checklist ?? undefined) as Prisma.InputJsonValue | undefined,
        partsUsed: (report?.partsUsed ?? undefined) as Prisma.InputJsonValue | undefined,
        photos: (report?.photos ?? undefined) as Prisma.InputJsonValue | undefined,
        signature: (report?.signature ?? undefined) as Prisma.InputJsonValue | undefined,
        offlineQueuedAt: report?.offlineQueuedAt
          ? new Date(report.offlineQueuedAt)
          : undefined,
        submittedFrom: report?.submittedFrom,
      },
      update: {
        summaryNotes: dto.completionNotes,
        checklist: (report?.checklist ?? undefined) as Prisma.InputJsonValue | undefined,
        partsUsed: (report?.partsUsed ?? undefined) as Prisma.InputJsonValue | undefined,
        photos: (report?.photos ?? undefined) as Prisma.InputJsonValue | undefined,
        signature: (report?.signature ?? undefined) as Prisma.InputJsonValue | undefined,
        offlineQueuedAt: report?.offlineQueuedAt
          ? new Date(report.offlineQueuedAt)
          : undefined,
        submittedFrom: report?.submittedFrom,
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

    if (existingVisit) {
      return;
    }

    if (contract.consumedVisits >= contract.includedVisits) {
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

  private readonly technicianSelect = {
    id: true,
    email: true,
    fullName: true,
    active: true,
    createdAt: true,
    technician: {
      select: {
        id: true,
        skillLevel: true,
        certifications: true,
      },
    },
    stockLocations: {
      where: { type: StockLocationType.TECHNICIAN_VAN },
      select: { id: true, code: true, name: true },
      take: 1,
    },
  } as const;

  async listTechnicians() {
    return this.prisma.user.findMany({
      where: { technician: { isNot: null } },
      select: this.technicianSelect,
      orderBy: { fullName: 'asc' },
    });
  }

  async createVanLocation(userId: string, actorId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, fullName: true, technician: true },
    });

    if (!user || !user.technician) {
      throw new NotFoundException('Technician not found');
    }

    const existing = await this.prisma.stockLocation.findFirst({
      where: { technicianUserId: userId, type: StockLocationType.TECHNICIAN_VAN },
    });

    if (existing) {
      throw new BadRequestException('Technician already has a van location');
    }

    const vanCode = this.buildVanCode(user.email);
    const location = await this.prisma.stockLocation.create({
      data: {
        code: vanCode,
        name: `${user.fullName} Van`,
        type: StockLocationType.TECHNICIAN_VAN,
        technicianUserId: userId,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_TECHNICIAN_VAN_LOCATION',
      entityName: 'StockLocation',
      entityId: location.id,
      afterData: location,
    });

    return location;
  }

  async createTechnician(dto: CreateTechnicianDto, actorId: string) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new BadRequestException('A user with this email already exists');
    }

    const technicianRole = await this.prisma.role.findUnique({ where: { code: 'TECHNICIAN' } });
    if (!technicianRole) {
      throw new BadRequestException('TECHNICIAN role not found — seed the database first');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const vanCode = this.buildVanCode(dto.email);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: dto.email,
          fullName: dto.fullName,
          passwordHash,
          passwordResetRequired: true,
          roles: {
            create: { roleId: technicianRole.id },
          },
          technician: {
            create: {
              skillLevel: dto.skillLevel,
              certifications: dto.certifications,
            },
          },
        },
        select: this.technicianSelect,
      });

      await tx.stockLocation.create({
        data: {
          code: vanCode,
          name: `${dto.fullName} Van`,
          type: StockLocationType.TECHNICIAN_VAN,
          technicianUserId: created.id,
        },
      });

      return created;
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_TECHNICIAN',
      entityName: 'User',
      entityId: user.id,
      afterData: { id: user.id, email: user.email, fullName: user.fullName },
    });

    return user;
  }

  async setTechnicianActive(userId: string, active: boolean, actorId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, technician: true },
    });

    if (!user || !user.technician) {
      throw new NotFoundException('Technician not found');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { active },
      select: this.technicianSelect,
    });

    await this.auditService.log({
      actorId,
      action: active ? 'ACTIVATE_TECHNICIAN' : 'DEACTIVATE_TECHNICIAN',
      entityName: 'User',
      entityId: userId,
      afterData: { id: userId, active },
    });

    return updated;
  }

  private buildVanCode(email: string): string {
    const local = email.split('@')[0] ?? email;
    const sanitized = local.toUpperCase().replace(/[^A-Z0-9]/g, '-').slice(0, 20);
    return `VAN-${sanitized}`;
  }
}
