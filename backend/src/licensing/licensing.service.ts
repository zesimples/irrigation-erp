import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InvoiceLineStatus, LicenseStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLicenseDto } from './dto/create-license.dto';

const OVERDUE_GRACE_DAYS = 15;

@Injectable()
export class LicensingService {
  private readonly logger = new Logger(LicensingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async createLicense(dto: CreateLicenseDto, user: AuthUser) {
    const [customer, asset] = await Promise.all([
      this.prisma.customer.findUnique({ where: { id: dto.customerId } }),
      this.prisma.installedAsset.findUnique({ where: { id: dto.installedAssetId } }),
    ]);

    if (!customer) throw new NotFoundException(`Customer ${dto.customerId} not found`);
    if (!asset) throw new NotFoundException(`Asset ${dto.installedAssetId} not found`);

    const existing = await this.prisma.appLicense.findUnique({
      where: { installedAssetId: dto.installedAssetId },
    });

    if (existing) {
      throw new ConflictException(
        `License already exists for asset ${dto.installedAssetId} (status: ${existing.status})`,
      );
    }

    const license = await this.prisma.appLicense.create({
      data: {
        customerId: dto.customerId,
        installedAssetId: dto.installedAssetId,
        status: LicenseStatus.ACTIVE,
      },
    });

    await this.recordTransition(license.id, null, LicenseStatus.ACTIVE, 'License created');

    await this.auditService.log({
      actorId: user.id,
      action: 'CREATE_APP_LICENSE',
      entityName: 'AppLicense',
      entityId: license.id,
      afterData: license,
    });

    return license;
  }

  async getLicense(licenseId: string) {
    const license = await this.prisma.appLicense.findUnique({
      where: { id: licenseId },
      include: {
        customer: { select: { id: true, code: true, legalName: true } },
        installedAsset: { select: { id: true, assetTag: true } },
        transitions: { orderBy: { triggeredAt: 'desc' } },
      },
    });

    if (!license) throw new NotFoundException(`License ${licenseId} not found`);
    return license;
  }

  async getLicenseByAsset(assetId: string) {
    return this.prisma.appLicense.findUnique({
      where: { installedAssetId: assetId },
      include: {
        transitions: { orderBy: { triggeredAt: 'desc' }, take: 10 },
      },
    });
  }

  async listLicenses(customerId?: string) {
    return this.prisma.appLicense.findMany({
      where: customerId ? { customerId } : undefined,
      include: {
        customer: { select: { id: true, code: true, legalName: true } },
        installedAsset: { select: { id: true, assetTag: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeLicense(licenseId: string, reason: string, user: AuthUser) {
    const license = await this.prisma.appLicense.findUnique({
      where: { id: licenseId },
    });

    if (!license) throw new NotFoundException(`License ${licenseId} not found`);

    const old = license.status;
    const updated = await this.prisma.appLicense.update({
      where: { id: licenseId },
      data: { status: LicenseStatus.REVOKED },
    });

    await this.recordTransition(licenseId, old, LicenseStatus.REVOKED, reason);

    await this.auditService.log({
      actorId: user.id,
      action: 'REVOKE_LICENSE',
      entityName: 'AppLicense',
      entityId: licenseId,
      beforeData: { status: old },
      afterData: { status: updated.status },
      metadata: { reason },
    });

    return updated;
  }

  /**
   * Daily scheduled job: check all Active licenses for overdue billing.
   * Suspends if unpaid > OVERDUE_GRACE_DAYS, reactivates if paid.
   * Idempotent — safe to run multiple times per day.
   */
  async runSuspensionCheck(): Promise<{ suspended: number; reactivated: number; skipped: number }> {
    const licenses = await this.prisma.appLicense.findMany({
      where: {
        status: { in: [LicenseStatus.ACTIVE, LicenseStatus.SUSPENDED] },
      },
      include: {
        installedAsset: { select: { customerId: true } },
      },
    });

    let suspended = 0;
    let reactivated = 0;
    let skipped = 0;

    for (const license of licenses) {
      const result = await this.checkOneLicense(license);
      if (result === 'suspended') suspended++;
      else if (result === 'reactivated') reactivated++;
      else if (result === 'skipped') skipped++;
    }

    this.logger.log(
      `License suspension check complete — suspended: ${suspended}, reactivated: ${reactivated}, skipped: ${skipped}`,
    );

    return { suspended, reactivated, skipped };
  }

  // ─── Private ────────────────────────────────────────────────────────────────

  private async checkOneLicense(
    license: { id: string; status: LicenseStatus; installedAssetId: string; installedAsset: { customerId: string } },
  ): Promise<'suspended' | 'reactivated' | 'skipped' | 'no_change'> {
    // M8 contract override: if an active contract covers the App license, skip suspension
    const appContract = await this.findAppLicenseCoveringContract(
      license.installedAsset.customerId,
    );

    if (appContract) {
      this.logger.debug(
        `License ${license.id} skipped — covered by contract ${appContract.id}`,
      );
      return 'skipped';
    }

    // Check billing: find the most recent annual fee invoice line for this asset
    const schedule = await this.prisma.billingSchedule.findUnique({
      where: { installedAssetId: license.installedAssetId },
    });

    if (!schedule) {
      // No billing schedule yet — nothing to check
      return 'no_change';
    }

    const latestLine = await this.prisma.annualFeeInvoiceLine.findFirst({
      where: {
        scheduleId: schedule.id,
        feeCatalogue: { code: { contains: 'APP' } },
      },
      orderBy: { dueDate: 'desc' },
    });

    if (!latestLine) return 'no_change';

    const today = new Date();
    const graceCutoff = new Date(latestLine.dueDate);
    graceCutoff.setDate(graceCutoff.getDate() + OVERDUE_GRACE_DAYS);

    const isOverdue =
      latestLine.status === InvoiceLineStatus.PENDING && today > graceCutoff;
    const isPaid = latestLine.status === InvoiceLineStatus.BILLED;

    if (isOverdue && license.status === LicenseStatus.ACTIVE) {
      await this.transitionLicense(license.id, LicenseStatus.SUSPENDED, 'Invoice overdue > 15 days');
      return 'suspended';
    }

    if (isPaid && license.status === LicenseStatus.SUSPENDED) {
      await this.transitionLicense(license.id, LicenseStatus.ACTIVE, 'Invoice paid — license reactivated');
      return 'reactivated';
    }

    return 'no_change';
  }

  private async transitionLicense(licenseId: string, newStatus: LicenseStatus, reason: string) {
    const license = await this.prisma.appLicense.findUniqueOrThrow({
      where: { id: licenseId },
    });

    await this.prisma.appLicense.update({
      where: { id: licenseId },
      data: { status: newStatus },
    });

    await this.recordTransition(licenseId, license.status, newStatus, reason);
  }

  private async recordTransition(
    licenseId: string,
    oldStatus: LicenseStatus | null,
    newStatus: LicenseStatus,
    reason: string,
  ) {
    await this.prisma.licenseTransitionLog.create({
      data: {
        licenseId,
        oldStatus: oldStatus ?? newStatus,
        newStatus,
        reason,
      },
    });
  }

  /**
   * Check if an active service contract covers the App license for this customer.
   * Uses `terms.includesAppLicense === true`.
   */
  private async findAppLicenseCoveringContract(customerId: string) {
    const contracts = await this.prisma.serviceContract.findMany({
      where: {
        customerId,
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
