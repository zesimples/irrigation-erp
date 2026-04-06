import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SimCardStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { JobsService } from '../jobs/jobs.service';
import { AssignSimDto } from './dto/assign-sim.dto';
import { CreateSimCardDto } from './dto/create-sim-card.dto';
import { SetInstallationDateDto } from './dto/set-installation-date.dto';
import { UpdateSimStatusDto } from './dto/update-sim-status.dto';

@Injectable()
export class SimLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly jobsService: JobsService,
  ) {}

  // ─── SIM Card CRUD ──────────────────────────────────────────────────────────

  async createSim(dto: CreateSimCardDto, user: AuthUser) {
    const existing = await this.prisma.simCard.findUnique({
      where: { iccid: dto.iccid },
    });

    if (existing) {
      throw new ConflictException(`SIM card ${dto.iccid} already registered`);
    }

    const sim = await this.prisma.simCard.create({
      data: {
        iccid: dto.iccid,
        carrier: dto.carrier,
        dataPlan: dto.dataPlan,
        status: dto.status ?? SimCardStatus.ACTIVE,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'CREATE_SIM_CARD',
      entityName: 'SimCard',
      entityId: sim.iccid,
      afterData: sim,
    });

    return sim;
  }

  async listSims() {
    return this.prisma.simCard.findMany({
      include: { installedAsset: { select: { id: true, assetTag: true } } },
      orderBy: { iccid: 'asc' },
    });
  }

  async getSim(iccid: string) {
    const sim = await this.prisma.simCard.findUnique({
      where: { iccid },
      include: {
        installedAsset: {
          select: { id: true, assetTag: true, installationDate: true },
        },
      },
    });

    if (!sim) throw new NotFoundException(`SIM card ${iccid} not found`);

    // Fetch swap history via SimSwapHistory (ICCID appears as old or new)
    const swapHistory = await this.prisma.simSwapHistory.findMany({
      where: {
        OR: [{ oldIccid: iccid }, { newIccid: iccid }],
      },
      include: { swappedBy: { select: { id: true, fullName: true } } },
      orderBy: { swappedAt: 'desc' },
    });

    return { ...sim, swapHistory };
  }

  async updateSimStatus(iccid: string, dto: UpdateSimStatusDto, user: AuthUser) {
    const sim = await this.prisma.simCard.findUnique({ where: { iccid } });
    if (!sim) throw new NotFoundException(`SIM card ${iccid} not found`);

    const updated = await this.prisma.simCard.update({
      where: { iccid },
      data: { status: dto.status },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'UPDATE_SIM_STATUS',
      entityName: 'SimCard',
      entityId: iccid,
      beforeData: { status: sim.status },
      afterData: { status: updated.status },
    });

    return updated;
  }

  // ─── SIM ↔ Asset assignment ─────────────────────────────────────────────────

  async assignSimToAsset(assetId: string, dto: AssignSimDto, user: AuthUser) {
    const [asset, sim] = await Promise.all([
      this.prisma.installedAsset.findUnique({ where: { id: assetId } }),
      this.prisma.simCard.findUnique({ where: { iccid: dto.iccid } }),
    ]);

    if (!asset) throw new NotFoundException(`Asset ${assetId} not found`);
    if (!sim) throw new NotFoundException(`SIM card ${dto.iccid} not found`);
    if (sim.status === SimCardStatus.RETIRED) {
      throw new BadRequestException(`Cannot assign a RETIRED SIM card`);
    }

    // Check if the new ICCID is already assigned to another asset
    const conflict = await this.prisma.installedAsset.findUnique({
      where: { simIccid: dto.iccid },
    });
    if (conflict && conflict.id !== assetId) {
      throw new ConflictException(
        `SIM ${dto.iccid} is already assigned to asset ${conflict.assetTag}`,
      );
    }

    const oldIccid = asset.simIccid;

    await this.prisma.$transaction([
      // Swap the SIM on the asset
      this.prisma.installedAsset.update({
        where: { id: assetId },
        data: { simIccid: dto.iccid },
      }),
      // Append-only audit log
      this.prisma.simSwapHistory.create({
        data: {
          installedAssetId: assetId,
          oldIccid,
          newIccid: dto.iccid,
          swappedById: user.id,
        },
      }),
    ]);

    await this.auditService.log({
      actorId: user.id,
      action: 'ASSIGN_SIM',
      entityName: 'InstalledAsset',
      entityId: assetId,
      beforeData: { simIccid: oldIccid },
      afterData: { simIccid: dto.iccid },
    });

    return this.prisma.installedAsset.findUniqueOrThrow({
      where: { id: assetId },
      include: { simCard: true },
    });
  }

  async unassignSim(assetId: string, user: AuthUser) {
    const asset = await this.prisma.installedAsset.findUnique({
      where: { id: assetId },
    });

    if (!asset) throw new NotFoundException(`Asset ${assetId} not found`);
    if (!asset.simIccid) {
      throw new BadRequestException(`Asset ${assetId} has no SIM assigned`);
    }

    const oldIccid = asset.simIccid;

    await this.prisma.$transaction([
      this.prisma.installedAsset.update({
        where: { id: assetId },
        data: { simIccid: null },
      }),
      this.prisma.simSwapHistory.create({
        data: {
          installedAssetId: assetId,
          oldIccid,
          newIccid: null,
          swappedById: user.id,
        },
      }),
    ]);

    await this.auditService.log({
      actorId: user.id,
      action: 'UNASSIGN_SIM',
      entityName: 'InstalledAsset',
      entityId: assetId,
      beforeData: { simIccid: oldIccid },
      afterData: { simIccid: null },
    });

    return { assetId, unassignedIccid: oldIccid };
  }

  // ─── Installation date & warranty ──────────────────────────────────────────

  async setInstallationDate(
    assetId: string,
    dto: SetInstallationDateDto,
    user: AuthUser,
  ) {
    const asset = await this.prisma.installedAsset.findUnique({
      where: { id: assetId },
    });

    if (!asset) throw new NotFoundException(`Asset ${assetId} not found`);

    const installationDate = new Date(dto.installationDate);

    const updated = await this.prisma.installedAsset.update({
      where: { id: assetId },
      data: {
        installationDate,
        warrantyMonths: dto.warrantyMonths ?? asset.warrantyMonths,
      },
    });

    // Emit domain event via StateTransitionEvent so Module B can subscribe
    await this.prisma.stateTransitionEvent.create({
      data: {
        entityType: 'InstalledAsset',
        entityId: assetId,
        fromState: asset.installationDate ? 'INSTALLED' : 'UNINSTALLED',
        toState: 'INSTALLED',
        triggerAction: 'equipment.installed',
        metadata: {
          installationDate: installationDate.toISOString(),
          warrantyMonths: updated.warrantyMonths,
        },
        triggeredById: user.id,
      },
    });

    // Enqueue billing schedule setup job
    await this.jobsService.enqueue(
      'SETUP_BILLING_SCHEDULE',
      { installedAssetId: assetId, installationDate: installationDate.toISOString() },
      user.id,
      { maxAttempts: 5 },
    );

    await this.auditService.log({
      actorId: user.id,
      action: 'SET_INSTALLATION_DATE',
      entityName: 'InstalledAsset',
      entityId: assetId,
      beforeData: { installationDate: asset.installationDate },
      afterData: { installationDate, warrantyMonths: updated.warrantyMonths },
    });

    return updated;
  }

  async getSimSwapHistory(assetId: string) {
    const asset = await this.prisma.installedAsset.findUnique({
      where: { id: assetId },
    });
    if (!asset) throw new NotFoundException(`Asset ${assetId} not found`);

    return this.prisma.simSwapHistory.findMany({
      where: { installedAssetId: assetId },
      include: { swappedBy: { select: { id: true, fullName: true } } },
      orderBy: { swappedAt: 'desc' },
    });
  }

  /**
   * Cross-reference SIM status vs. device telemetry last_seen_at to detect
   * carrier-side issues: SIM suspended but device still reporting = carrier issue.
   */
  async detectConnectivityAnomalies() {
    const assets = await this.prisma.installedAsset.findMany({
      where: {
        simIccid: { not: null },
        simCard: { status: SimCardStatus.SUSPENDED },
        telemetryDevice: {
          lastSeenAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      },
      include: {
        simCard: true,
        telemetryDevice: { select: { lastSeenAt: true, healthStatus: true } },
      },
    });

    return assets.map((a) => ({
      assetId: a.id,
      assetTag: a.assetTag,
      simIccid: a.simIccid,
      simStatus: a.simCard?.status,
      deviceLastSeen: a.telemetryDevice?.lastSeenAt,
      anomaly: 'SIM_SUSPENDED_BUT_DEVICE_REPORTING',
    }));
  }
}
