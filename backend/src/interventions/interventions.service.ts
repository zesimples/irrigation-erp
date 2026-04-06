import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InterventionType } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInterventionDto } from './dto/create-intervention.dto';

@Injectable()
export class InterventionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async createIntervention(dto: CreateInterventionDto, user: AuthUser) {
    // Validate: ACCIDENT type requires damage_description and ≥1 attachment
    if (dto.type === InterventionType.ACCIDENT) {
      if (!dto.damageDescription || dto.damageDescription.trim() === '') {
        throw new BadRequestException(
          'damageDescription is required for ACCIDENT interventions',
        );
      }
      if (!dto.attachments || dto.attachments.length === 0) {
        throw new BadRequestException(
          'At least one attachment is required for ACCIDENT interventions',
        );
      }
    }

    const [asset, workOrder] = await Promise.all([
      this.prisma.installedAsset.findUnique({ where: { id: dto.installedAssetId } }),
      dto.workOrderId
        ? this.prisma.workOrder.findUnique({ where: { id: dto.workOrderId } })
        : Promise.resolve(null),
    ]);

    if (!asset) {
      throw new NotFoundException(`Asset ${dto.installedAssetId} not found`);
    }
    if (dto.workOrderId && !workOrder) {
      throw new NotFoundException(`Work order ${dto.workOrderId} not found`);
    }

    const intervention = await this.prisma.intervention.create({
      data: {
        installedAssetId: dto.installedAssetId,
        workOrderId: dto.workOrderId,
        type: dto.type,
        description: dto.description,
        damageDescription: dto.damageDescription,
        attachments: dto.attachments ? dto.attachments : undefined,
        technicianId: dto.technicianId ?? user.id,
      },
      include: {
        installedAsset: { select: { id: true, assetTag: true } },
        workOrder: { select: { id: true, workOrderNumber: true } },
        technician: { select: { id: true, fullName: true } },
      },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'CREATE_INTERVENTION',
      entityName: 'Intervention',
      entityId: intervention.id,
      afterData: { type: intervention.type, installedAssetId: intervention.installedAssetId },
    });

    return intervention;
  }

  /**
   * Auto-create a draft Intervention from a closed work order close report.
   * Called when technician flags "requires follow-up quote" on WO close.
   */
  async createFromCloseReport(
    workOrderId: string,
    requiresFollowUp: boolean,
    user: AuthUser,
  ) {
    if (!requiresFollowUp) return null;

    const closeReport = await this.prisma.workOrderCloseReport.findUnique({
      where: { workOrderId },
      include: {
        workOrder: {
          include: {
            installedAsset: true,
          },
        },
      },
    });

    if (!closeReport) return null;

    const { workOrder } = closeReport;
    if (!workOrder.installedAssetId) return null;

    // Pre-populate from close report
    const description =
      closeReport.summaryNotes ??
      `Follow-up intervention from work order ${workOrder.workOrderNumber}`;

    const photos = Array.isArray(closeReport.photos)
      ? (closeReport.photos as string[])
      : [];

    return this.createIntervention(
      {
        installedAssetId: workOrder.installedAssetId,
        workOrderId,
        type: InterventionType.CORRECTIVE,
        description,
        attachments: photos,
        technicianId: user.id,
      },
      user,
    );
  }

  async listInterventions(assetId?: string) {
    return this.prisma.intervention.findMany({
      where: assetId ? { installedAssetId: assetId } : undefined,
      include: {
        installedAsset: { select: { id: true, assetTag: true } },
        workOrder: { select: { id: true, workOrderNumber: true } },
        technician: { select: { id: true, fullName: true } },
        proposals: { select: { id: true, proposalNumber: true, version: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getIntervention(id: string) {
    const intervention = await this.prisma.intervention.findUnique({
      where: { id },
      include: {
        installedAsset: { select: { id: true, assetTag: true } },
        workOrder: { select: { id: true, workOrderNumber: true } },
        technician: { select: { id: true, fullName: true } },
        proposals: {
          orderBy: [{ proposalNumber: 'asc' }, { version: 'desc' }],
        },
      },
    });

    if (!intervention) throw new NotFoundException(`Intervention ${id} not found`);
    return intervention;
  }
}
