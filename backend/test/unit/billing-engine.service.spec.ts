import { BillingEngineService } from '../../src/billing-engine/billing-engine.service';
import { Decimal } from '@prisma/client/runtime/library';

// Use string literals since the new enums aren't yet in the generated Prisma client
const BillingScheduleStatus = { ACTIVE: 'ACTIVE', PAUSED: 'PAUSED', CANCELLED: 'CANCELLED' } as const;
const InvoiceLineStatus = { PENDING: 'PENDING', BILLED: 'BILLED', WAIVED: 'WAIVED', SKIPPED: 'SKIPPED' } as const;

describe('BillingEngineService', () => {
  const assetId = 'asset-1';

  function buildService(overrides?: {
    existingSchedule?: object | null;
    contractTerms?: Record<string, unknown> | null;
    assetStatus?: string;
  }) {
    const schedule = overrides?.existingSchedule;
    const assetStatus = overrides?.assetStatus ?? 'ACTIVE';
    const terms = overrides?.contractTerms ?? null;

    const fees = [
      { id: 'fee-sim', code: 'SIM_ANNUAL_FEE', name: 'SIM Annual', unitPrice: new Decimal('12.00'), currency: 'EUR' },
      { id: 'fee-app', code: 'APP_ANNUAL_FEE', name: 'App Annual', unitPrice: new Decimal('24.00'), currency: 'EUR' },
    ];

    const prisma = {
      serviceFeeCatalogue: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'new-fee', ...data })),
        findMany: jest.fn().mockResolvedValue(fees),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'fee-1', ...data })),
      },
      billingSchedule: {
        findUnique: jest.fn().mockResolvedValue(schedule === undefined ? null : schedule),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'sched-1', ...data, items: [] })),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'sched-1', ...data })),
      },
      installedAsset: {
        findUnique: jest.fn().mockResolvedValue({ id: assetId, customerId: 'cust-1', status: assetStatus }),
      },
      serviceContract: {
        findMany: jest.fn().mockResolvedValue(
          terms ? [{ id: 'cont-1', contractNumber: 'CN-001', terms, includedVisits: 5, consumedVisits: 1, endDate: new Date('2099-01-01') }] : [],
        ),
      },
      annualFeeInvoiceLine: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'line-1', ...data })),
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn().mockImplementation((fn) =>
        typeof fn === 'function' ? fn(prisma) : Promise.all(fn),
      ),
    };

    const audit = { log: jest.fn() };
    return {
      service: new BillingEngineService(prisma as never, audit as never),
      prisma,
    };
  }

  describe('setupBillingSchedule — T+1 billing date math', () => {
    it('sets first billing date to installation_date + 365 days', async () => {
      const { service, prisma } = buildService();
      const installDate = new Date('2026-01-15');
      await service.setupBillingSchedule(assetId, installDate);

      const expectedNextDue = new Date('2026-01-15');
      expectedNextDue.setDate(expectedNextDue.getDate() + 365);

      expect(prisma.billingSchedule.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            nextDueDate: expectedNextDue,
          }),
        }),
      );
    });

    it('is idempotent — returns existing schedule without creating a new one', async () => {
      const existing = { id: 'existing-sched', status: BillingScheduleStatus.ACTIVE };
      const { service, prisma } = buildService({ existingSchedule: existing });
      const result = await service.setupBillingSchedule(assetId, new Date());
      expect(result.created).toBe(false);
      expect(result.scheduleId).toBe('existing-sched');
      expect(prisma.billingSchedule.create).not.toHaveBeenCalled();
    });

    it('skips SIM fee when connectivity-covering contract exists', async () => {
      const { service, prisma } = buildService({
        contractTerms: { includesConnectivityFee: true },
      });
      await service.setupBillingSchedule(assetId, new Date('2026-01-01'));

      const createCall = (prisma.billingSchedule.create as jest.Mock).mock.calls[0][0];
      const items: Array<{ feeCatalogueId: string }> = createCall.data.items.create;
      // Should only include APP fee, not SIM fee
      expect(items.every((i) => i.feeCatalogueId !== 'fee-sim')).toBe(true);
    });
  });

  describe('advanceBillingCycles', () => {
    it('pauses schedule when asset is INACTIVE', async () => {
      const { service, prisma } = buildService({ assetStatus: 'INACTIVE' });
      // Simulate a due schedule
      (prisma.billingSchedule.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'sched-1',
          installedAssetId: assetId,
          nextDueDate: new Date('2025-01-01'),
          status: BillingScheduleStatus.ACTIVE,
          items: [],
          installedAsset: { id: assetId, customerId: 'cust-1', status: 'INACTIVE' },
        },
      ]);

      await service.advanceBillingCycles();

      expect(prisma.billingSchedule.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: BillingScheduleStatus.PAUSED }),
        }),
      );
    });

    it('skips billing line generation when already exists (idempotent)', async () => {
      const dueDate = new Date('2025-01-01');
      const { service, prisma } = buildService();
      (prisma.billingSchedule.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'sched-1',
          installedAssetId: assetId,
          nextDueDate: dueDate,
          status: BillingScheduleStatus.ACTIVE,
          items: [
            { feeCatalogueId: 'fee-app', feeCatalogue: { id: 'fee-app', code: 'APP_ANNUAL_FEE', unitPrice: new Decimal('24') } },
          ],
          installedAsset: { id: assetId, customerId: 'cust-1', status: 'ACTIVE' },
        },
      ]);
      // Simulate existing line
      (prisma.annualFeeInvoiceLine.findFirst as jest.Mock).mockResolvedValue({ id: 'existing' });

      await service.advanceBillingCycles();

      expect(prisma.annualFeeInvoiceLine.create).not.toHaveBeenCalled();
    });
  });

  describe('M8 contract override — double-billing prevention', () => {
    it('marks SIM line as SKIPPED when connectivity contract exists', async () => {
      const dueDate = new Date('2025-01-01');
      const { service, prisma } = buildService({
        contractTerms: { includesConnectivityFee: true },
      });

      (prisma.billingSchedule.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'sched-1',
          installedAssetId: assetId,
          nextDueDate: dueDate,
          status: BillingScheduleStatus.ACTIVE,
          items: [
            { feeCatalogueId: 'fee-sim', feeCatalogue: { id: 'fee-sim', code: 'SIM_ANNUAL_FEE', unitPrice: new Decimal('12') } },
          ],
          installedAsset: { id: assetId, customerId: 'cust-1', status: 'ACTIVE' },
        },
      ]);

      await service.advanceBillingCycles();

      expect(prisma.annualFeeInvoiceLine.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: InvoiceLineStatus.SKIPPED,
            skippedReason: expect.stringContaining('cont-1'),
          }),
        }),
      );
    });
  });
});
