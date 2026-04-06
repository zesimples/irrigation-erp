import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BillingScheduleStatus, InvoiceLineStatus, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFeeCatalogueDto, UpdateFeeCatalogueDto } from './dto/create-fee-catalogue.dto';
import {
  CancelScheduleDto,
  PauseScheduleDto,
  ResumeScheduleDto,
} from './dto/override-schedule.dto';

@Injectable()
export class BillingEngineService {
  private readonly logger = new Logger(BillingEngineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ─── Service Fee Catalogue ──────────────────────────────────────────────────

  async createFeeCatalogue(dto: CreateFeeCatalogueDto, user: AuthUser) {
    const existing = await this.prisma.serviceFeeCatalogue.findUnique({
      where: { code: dto.code },
    });

    if (existing) {
      throw new ConflictException(`Fee catalogue code "${dto.code}" already exists`);
    }

    const fee = await this.prisma.serviceFeeCatalogue.create({
      data: {
        code: dto.code,
        name: dto.name,
        unitPrice: new Prisma.Decimal(dto.unitPrice),
        currency: dto.currency ?? 'EUR',
      },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'CREATE_FEE_CATALOGUE',
      entityName: 'ServiceFeeCatalogue',
      entityId: fee.id,
      afterData: fee,
    });

    return fee;
  }

  async listFeeCatalogue() {
    return this.prisma.serviceFeeCatalogue.findMany({
      orderBy: { code: 'asc' },
    });
  }

  async updateFeeCatalogue(id: string, dto: UpdateFeeCatalogueDto, user: AuthUser) {
    const fee = await this.prisma.serviceFeeCatalogue.findUnique({ where: { id } });
    if (!fee) throw new NotFoundException(`Fee catalogue ${id} not found`);

    const data: Prisma.ServiceFeeCatalogueUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.unitPrice !== undefined) data.unitPrice = new Prisma.Decimal(dto.unitPrice);
    if (dto.active !== undefined) data.active = dto.active;

    const updated = await this.prisma.serviceFeeCatalogue.update({
      where: { id },
      data,
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'UPDATE_FEE_CATALOGUE',
      entityName: 'ServiceFeeCatalogue',
      entityId: id,
      beforeData: fee,
      afterData: updated,
    });

    return updated;
  }

  // ─── Billing Schedule setup (called by job SETUP_BILLING_SCHEDULE) ──────────

  /**
   * Idempotent: safe to call multiple times for the same asset.
   * Called when the equipment.installed event fires (via job queue).
   */
  async setupBillingSchedule(
    installedAssetId: string,
    installationDate: Date,
  ): Promise<{ created: boolean; scheduleId: string }> {
    // Check for existing active/paused schedule
    const existing = await this.prisma.billingSchedule.findUnique({
      where: { installedAssetId },
    });

    if (existing && existing.status !== BillingScheduleStatus.CANCELLED) {
      this.logger.log(
        `Billing schedule already exists for asset ${installedAssetId} (id=${existing.id}, status=${existing.status})`,
      );
      return { created: false, scheduleId: existing.id };
    }

    // Check if a service contract covers connectivity fees (avoid double-billing)
    const connectivityContract = await this.findConnectivityCoveringContract(installedAssetId);

    // Fetch active fee catalogue items
    const fees = await this.prisma.serviceFeeCatalogue.findMany({
      where: { active: true },
    });

    if (fees.length === 0) {
      this.logger.warn(
        `No active service fees in catalogue — billing schedule for asset ${installedAssetId} will have no line items`,
      );
    }

    // first_billing_date = installation_date + 365 days
    const nextDueDate = new Date(installationDate);
    nextDueDate.setDate(nextDueDate.getDate() + 365);

    const schedule = await this.prisma.$transaction(async (tx) => {
      // If there's a cancelled schedule, leave it as audit trail; create new one
      const newSchedule = await tx.billingSchedule.create({
        data: {
          installedAssetId,
          nextDueDate,
          recurrence: 'ANNUAL',
          status: BillingScheduleStatus.ACTIVE,
          items: {
            create: fees
              .filter((f) => {
                // Skip SIM fee if a connectivity-covering contract exists
                if (connectivityContract && f.code.includes('SIM')) return false;
                return true;
              })
              .map((f) => ({
                feeCatalogueId: f.id,
                quantity: 1,
              })),
          },
        },
        include: { items: true },
      });

      return newSchedule;
    });

    this.logger.log(
      `Billing schedule ${schedule.id} created for asset ${installedAssetId}, first due ${nextDueDate.toISOString()}`,
    );

    return { created: true, scheduleId: schedule.id };
  }

  /**
   * Daily job: advance billing cycles and generate invoice lines.
   * Idempotent — duplicate calls on the same day are safe.
   */
  async advanceBillingCycles(): Promise<{ processed: number; generated: number }> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dueSchedules = await this.prisma.billingSchedule.findMany({
      where: {
        status: BillingScheduleStatus.ACTIVE,
        nextDueDate: { lte: today },
      },
      include: {
        items: { include: { feeCatalogue: true } },
        installedAsset: {
          select: {
            id: true,
            customerId: true,
            status: true,
          },
        },
      },
    });

    let generated = 0;

    for (const schedule of dueSchedules) {
      // Pause if asset is INACTIVE or RETIRED
      if (
        schedule.installedAsset.status === 'INACTIVE' ||
        schedule.installedAsset.status === 'RETIRED'
      ) {
        await this.prisma.billingSchedule.update({
          where: { id: schedule.id },
          data: { status: BillingScheduleStatus.PAUSED, pausedAt: new Date() },
        });
        this.logger.log(
          `Billing schedule ${schedule.id} paused — asset ${schedule.installedAssetId} is ${schedule.installedAsset.status}`,
        );
        continue;
      }

      // Re-check contract coverage for SIM fee at billing time
      const connectivityContract = await this.findConnectivityCoveringContract(
        schedule.installedAssetId,
      );
      const appContract = await this.findAppLicenseCoveringContract(
        schedule.installedAssetId,
      );

      await this.prisma.$transaction(async (tx) => {
        for (const item of schedule.items) {
          const isSimFee = item.feeCatalogue.code.includes('SIM');
          const isAppFee = item.feeCatalogue.code.includes('APP');

          const skipReason = isSimFee && connectivityContract
            ? `Covered by contract ${connectivityContract.id}`
            : isAppFee && appContract
              ? `Covered by contract ${appContract.id}`
              : null;

          // Idempotency: check if an invoice line already exists for this period
          const existingLine = await tx.annualFeeInvoiceLine.findFirst({
            where: {
              scheduleId: schedule.id,
              feeCatalogueId: item.feeCatalogueId,
              dueDate: schedule.nextDueDate,
            },
          });

          if (!existingLine) {
            await tx.annualFeeInvoiceLine.create({
              data: {
                scheduleId: schedule.id,
                feeCatalogueId: item.feeCatalogueId,
                dueDate: schedule.nextDueDate,
                unitPrice: item.feeCatalogue.unitPrice,
                status: skipReason ? InvoiceLineStatus.SKIPPED : InvoiceLineStatus.PENDING,
                skippedReason: skipReason,
              },
            });
            generated++;
          }
        }

        // Advance nextDueDate by 1 year
        const nextDue = new Date(schedule.nextDueDate);
        nextDue.setFullYear(nextDue.getFullYear() + 1);

        await tx.billingSchedule.update({
          where: { id: schedule.id },
          data: { nextDueDate: nextDue },
        });
      });
    }

    return { processed: dueSchedules.length, generated };
  }

  // ─── Schedule overrides ─────────────────────────────────────────────────────

  async pauseSchedule(assetId: string, dto: PauseScheduleDto, user: AuthUser) {
    const schedule = await this.requireSchedule(assetId);

    if (schedule.status !== BillingScheduleStatus.ACTIVE) {
      throw new BadRequestException(
        `Schedule is ${schedule.status} — only ACTIVE schedules can be paused`,
      );
    }

    const updated = await this.prisma.billingSchedule.update({
      where: { id: schedule.id },
      data: {
        status: BillingScheduleStatus.PAUSED,
        pausedAt: new Date(),
        cancelReason: dto.reason,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'PAUSE_BILLING_SCHEDULE',
      entityName: 'BillingSchedule',
      entityId: schedule.id,
      beforeData: { status: schedule.status },
      afterData: { status: updated.status },
      metadata: { reason: dto.reason },
    });

    return updated;
  }

  async resumeSchedule(assetId: string, dto: ResumeScheduleDto, user: AuthUser) {
    const schedule = await this.requireSchedule(assetId);

    if (schedule.status !== BillingScheduleStatus.PAUSED) {
      throw new BadRequestException(
        `Schedule is ${schedule.status} — only PAUSED schedules can be resumed`,
      );
    }

    const nextDueDate = dto.nextDueDate
      ? new Date(dto.nextDueDate)
      : schedule.nextDueDate;

    const updated = await this.prisma.billingSchedule.update({
      where: { id: schedule.id },
      data: {
        status: BillingScheduleStatus.ACTIVE,
        pausedAt: null,
        nextDueDate,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'RESUME_BILLING_SCHEDULE',
      entityName: 'BillingSchedule',
      entityId: schedule.id,
      beforeData: { status: schedule.status },
      afterData: { status: updated.status, nextDueDate },
    });

    return updated;
  }

  async cancelSchedule(assetId: string, dto: CancelScheduleDto, user: AuthUser) {
    const schedule = await this.requireSchedule(assetId);

    if (schedule.status === BillingScheduleStatus.CANCELLED) {
      throw new BadRequestException(`Schedule is already CANCELLED`);
    }

    const updated = await this.prisma.billingSchedule.update({
      where: { id: schedule.id },
      data: {
        status: BillingScheduleStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelReason: dto.reason,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'CANCEL_BILLING_SCHEDULE',
      entityName: 'BillingSchedule',
      entityId: schedule.id,
      beforeData: { status: schedule.status },
      afterData: { status: updated.status },
      metadata: { reason: dto.reason },
    });

    return updated;
  }

  async getScheduleForAsset(assetId: string) {
    return this.prisma.billingSchedule.findUnique({
      where: { installedAssetId: assetId },
      include: {
        items: { include: { feeCatalogue: true } },
        invoiceLines: { orderBy: { dueDate: 'desc' }, take: 24 },
      },
    });
  }

  async listPendingInvoiceLines() {
    return this.prisma.annualFeeInvoiceLine.findMany({
      where: { status: InvoiceLineStatus.PENDING },
      include: {
        schedule: {
          include: {
            installedAsset: { select: { id: true, assetTag: true, customerId: true } },
          },
        },
        feeCatalogue: true,
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  private async requireSchedule(assetId: string) {
    const schedule = await this.prisma.billingSchedule.findUnique({
      where: { installedAssetId: assetId },
    });

    if (!schedule) {
      throw new NotFoundException(`No billing schedule for asset ${assetId}`);
    }

    return schedule;
  }

  /**
   * Check if there is an active service contract that covers connectivity/SIM fees.
   * Uses the `terms` JSON field on ServiceContract — expects { includesConnectivityFee: true }.
   */
  private async findConnectivityCoveringContract(installedAssetId: string) {
    const asset = await this.prisma.installedAsset.findUnique({
      where: { id: installedAssetId },
      select: { customerId: true },
    });

    if (!asset) return null;

    const contracts = await this.prisma.serviceContract.findMany({
      where: {
        customerId: asset.customerId,
        status: 'ACTIVE',
        endDate: { gte: new Date() },
      },
    });

    return (
      contracts.find((c) => {
        const terms = c.terms as Record<string, unknown> | null;
        return terms?.includesConnectivityFee === true;
      }) ?? null
    );
  }

  /**
   * Check if there is an active service contract that covers the App license fee.
   * Uses the `terms` JSON field — expects { includesAppLicense: true }.
   */
  private async findAppLicenseCoveringContract(installedAssetId: string) {
    const asset = await this.prisma.installedAsset.findUnique({
      where: { id: installedAssetId },
      select: { customerId: true },
    });

    if (!asset) return null;

    const contracts = await this.prisma.serviceContract.findMany({
      where: {
        customerId: asset.customerId,
        status: 'ACTIVE',
        endDate: { gte: new Date() },
      },
    });

    return (
      contracts.find((c) => {
        const terms = c.terms as Record<string, unknown> | null;
        return terms?.includesAppLicense === true;
      }) ?? null
    );
  }
}
