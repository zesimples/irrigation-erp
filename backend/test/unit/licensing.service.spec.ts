import { ConflictException, NotFoundException } from '@nestjs/common';
import { LicensingService } from '../../src/licensing/licensing.service';

// Use string literals since new enums aren't yet in the generated Prisma client
const InvoiceLineStatus = { PENDING: 'PENDING', BILLED: 'BILLED', WAIVED: 'WAIVED', SKIPPED: 'SKIPPED' } as const;
type InvoiceLineStatus = typeof InvoiceLineStatus[keyof typeof InvoiceLineStatus];
const LicenseStatus = { ACTIVE: 'ACTIVE', SUSPENDED: 'SUSPENDED', REVOKED: 'REVOKED' } as const;
type LicenseStatus = typeof LicenseStatus[keyof typeof LicenseStatus];

describe('LicensingService', () => {
  const assetId = 'asset-1';
  const customerId = 'cust-1';

  const baseLicense: {
    id: string;
    customerId: string;
    installedAssetId: string;
    status: LicenseStatus;
    activatedAt: Date;
    createdAt: Date;
    updatedAt: Date;
    installedAsset: { customerId: string };
  } = {
    id: 'lic-1',
    customerId,
    installedAssetId: assetId,
    status: LicenseStatus.ACTIVE,
    activatedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    installedAsset: { customerId },
  };

  function buildService(overrides?: {
    license?: typeof baseLicense | null;
    contract?: { terms: Record<string, unknown> } | null;
    latestLine?: { status: InvoiceLineStatus; dueDate: Date } | null;
  }) {
    const license = overrides?.license === undefined ? baseLicense : overrides.license;
    const contract = overrides?.contract ?? null;
    const latestLine = overrides?.latestLine ?? null;

    const prisma = {
      customer: { findUnique: jest.fn().mockResolvedValue({ id: customerId }) },
      installedAsset: { findUnique: jest.fn().mockResolvedValue({ id: assetId }) },
      appLicense: {
        findUnique: jest.fn().mockResolvedValue(license),
        findUniqueOrThrow: jest.fn().mockResolvedValue(license),
        create: jest.fn().mockResolvedValue({ ...baseLicense, id: 'new-lic' }),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ ...license, ...data }),
        ),
        findMany: jest.fn().mockResolvedValue(license ? [{ ...license }] : []),
      },
      licenseTransitionLog: {
        create: jest.fn().mockResolvedValue({}),
      },
      serviceContract: {
        findMany: jest.fn().mockResolvedValue(
          contract ? [{ id: 'cont-1', terms: contract.terms, endDate: new Date('2099-01-01'), status: 'ACTIVE' }] : [],
        ),
      },
      billingSchedule: {
        findUnique: jest.fn().mockResolvedValue({ id: 'sched-1' }),
      },
      annualFeeInvoiceLine: {
        findFirst: jest.fn().mockResolvedValue(
          latestLine ? { id: 'line-1', feeCatalogue: { code: 'APP_ANNUAL_FEE' }, ...latestLine } : null,
        ),
      },
    };

    const audit = { log: jest.fn() };
    return { service: new LicensingService(prisma as never, audit as never), prisma };
  }

  describe('createLicense', () => {
    it('creates an active license and logs transition', async () => {
      const { service, prisma } = buildService({ license: null });
      const user = { id: 'user-1' } as never;
      const result = await service.createLicense({ customerId, installedAssetId: assetId }, user);
      expect(result.id).toBe('new-lic');
      expect(prisma.licenseTransitionLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ newStatus: LicenseStatus.ACTIVE }),
        }),
      );
    });

    it('throws ConflictException when license already exists', async () => {
      const { service } = buildService();
      await expect(
        service.createLicense({ customerId, installedAssetId: assetId }, { id: 'u' } as never),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('runSuspensionCheck — suspension/reactivation cycle', () => {
    it('suspends ACTIVE license when App fee invoice > 15 days overdue', async () => {
      const overdueDate = new Date();
      overdueDate.setDate(overdueDate.getDate() - 20); // 20 days ago

      const { service, prisma } = buildService({
        latestLine: { status: InvoiceLineStatus.PENDING, dueDate: overdueDate },
      });

      await service.runSuspensionCheck();

      expect(prisma.appLicense.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: LicenseStatus.SUSPENDED },
        }),
      );
      expect(prisma.licenseTransitionLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            oldStatus: LicenseStatus.ACTIVE,
            newStatus: LicenseStatus.SUSPENDED,
          }),
        }),
      );
    });

    it('does NOT suspend when invoice is within grace period (< 15 days overdue)', async () => {
      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 5); // only 5 days ago

      const { service, prisma } = buildService({
        latestLine: { status: InvoiceLineStatus.PENDING, dueDate: recentDate },
      });

      await service.runSuspensionCheck();

      expect(prisma.appLicense.update).not.toHaveBeenCalled();
    });

    it('reactivates SUSPENDED license when invoice is paid', async () => {
      const suspendedLicense = { ...baseLicense, status: LicenseStatus.SUSPENDED };
      const paidDueDate = new Date();
      paidDueDate.setDate(paidDueDate.getDate() - 20);

      const { service, prisma } = buildService({
        license: suspendedLicense,
        latestLine: { status: InvoiceLineStatus.BILLED, dueDate: paidDueDate },
      });

      await service.runSuspensionCheck();

      expect(prisma.appLicense.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: LicenseStatus.ACTIVE },
        }),
      );
    });

    it('skips suspension when M8 contract covers App license', async () => {
      const overdueDate = new Date();
      overdueDate.setDate(overdueDate.getDate() - 20);

      const { service, prisma } = buildService({
        contract: { terms: { includesAppLicense: true } },
        latestLine: { status: InvoiceLineStatus.PENDING, dueDate: overdueDate },
      });

      await service.runSuspensionCheck();

      expect(prisma.appLicense.update).not.toHaveBeenCalled();
      expect(prisma.licenseTransitionLog.create).not.toHaveBeenCalled();
    });
  });
});
