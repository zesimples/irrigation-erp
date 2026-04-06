import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { SimLifecycleService } from '../../src/sim-lifecycle/sim-lifecycle.service';

// Use string literals since new enums aren't yet in the generated Prisma client
const SimCardStatus = { ACTIVE: 'ACTIVE', SUSPENDED: 'SUSPENDED', RETIRED: 'RETIRED' } as const;
type SimCardStatus = typeof SimCardStatus[keyof typeof SimCardStatus];

describe('SimLifecycleService', () => {
  const baseAsset = {
    id: 'asset-1',
    assetTag: 'TAG-001',
    simIccid: null,
    installationDate: null,
    warrantyMonths: 12,
    status: 'ACTIVE',
  };

  const baseSim: {
    iccid: string;
    carrier: string;
    dataPlan: string;
    status: SimCardStatus;
  } = {
    iccid: '89000000000000000001',
    carrier: 'Vodafone',
    dataPlan: 'IoT-1GB',
    status: SimCardStatus.ACTIVE,
  };

  function buildService(overrides?: {
    asset?: typeof baseAsset | null;
    sim?: typeof baseSim | null;
    conflictAsset?: Partial<typeof baseAsset> | null;
  }) {
    const asset = overrides?.asset === null ? null : { ...baseAsset, ...overrides?.asset };
    const sim = overrides?.sim === null ? null : { ...baseSim, ...overrides?.sim };
    const conflictAsset = overrides?.conflictAsset ?? null;

    const prisma = {
      simCard: {
        findUnique: jest.fn().mockResolvedValue(sim),
        create: jest.fn().mockResolvedValue(sim),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ ...sim, ...data }),
        ),
        findMany: jest.fn().mockResolvedValue(sim ? [sim] : []),
      },
      installedAsset: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'asset-1') return Promise.resolve(asset);
          if (where.simIccid) {
            return Promise.resolve(conflictAsset ? { id: 'other-asset', assetTag: 'TAG-999', ...conflictAsset } : null);
          }
          return Promise.resolve(null);
        }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ ...asset, simCard: sim }),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ ...asset, ...data }),
        ),
        findMany: jest.fn().mockResolvedValue([]),
      },
      simSwapHistory: {
        create: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
      },
      stateTransitionEvent: {
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn().mockImplementation((ops) =>
        Promise.all(Array.isArray(ops) ? ops : [ops(prisma)]),
      ),
    };

    const audit = { log: jest.fn() };
    const jobs = { enqueue: jest.fn().mockResolvedValue({}) };

    return {
      service: new SimLifecycleService(prisma as never, audit as never, jobs as never),
      prisma,
    };
  }

  describe('assignSimToAsset', () => {
    it('assigns a SIM and records swap history', async () => {
      const { service, prisma } = buildService();
      const user = { id: 'user-1' } as never;
      await service.assignSimToAsset('asset-1', { iccid: '89000000000000000001' }, user);
      expect(prisma.simSwapHistory.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            installedAssetId: 'asset-1',
            newIccid: '89000000000000000001',
          }),
        }),
      );
    });

    it('rejects assignment of a RETIRED SIM', async () => {
      const { service } = buildService({ sim: { ...baseSim, status: SimCardStatus.RETIRED } });
      await expect(
        service.assignSimToAsset('asset-1', { iccid: '89000000000000000001' }, { id: 'u' } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('throws ConflictException when SIM already assigned to different asset', async () => {
      const { service } = buildService({ conflictAsset: { id: 'other-asset' } });
      await expect(
        service.assignSimToAsset('asset-1', { iccid: '89000000000000000001' }, { id: 'u' } as never),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws NotFoundException when asset not found', async () => {
      const { service } = buildService({ asset: null });
      await expect(
        service.assignSimToAsset('asset-1', { iccid: '89000000000000000001' }, { id: 'u' } as never),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('setInstallationDate', () => {
    it('emits equipment.installed StateTransitionEvent', async () => {
      const { service, prisma } = buildService();
      const user = { id: 'user-1' } as never;
      await service.setInstallationDate('asset-1', { installationDate: '2026-01-15' }, user);
      expect(prisma.stateTransitionEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            triggerAction: 'equipment.installed',
            entityType: 'InstalledAsset',
            entityId: 'asset-1',
          }),
        }),
      );
    });

    it('enqueues SETUP_BILLING_SCHEDULE job', async () => {
      const { service } = buildService();
      const jobs = (service as unknown as { jobsService: { enqueue: jest.Mock } }).jobsService;
      const user = { id: 'user-1' } as never;
      await service.setInstallationDate('asset-1', { installationDate: '2026-01-15' }, user);
      expect(jobs.enqueue).toHaveBeenCalledWith(
        'SETUP_BILLING_SCHEDULE',
        expect.objectContaining({ installedAssetId: 'asset-1' }),
        'user-1',
        expect.anything(),
      );
    });
  });

  describe('unassignSim', () => {
    it('throws BadRequestException when no SIM is assigned', async () => {
      const { service } = buildService({ asset: { ...baseAsset, simIccid: null } });
      await expect(
        service.unassignSim('asset-1', { id: 'u' } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
