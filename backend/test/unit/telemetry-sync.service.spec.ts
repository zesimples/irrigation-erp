import { EquipmentSyncJobKind, EquipmentSyncRunStatus, EquipmentSyncTriggerType } from '@prisma/client';
import { TelemetrySyncService } from '../../src/telemetry/integration/telemetry-sync.service';

describe('TelemetrySyncService', () => {
  function createService(overrides?: {
    existingRun?: Record<string, unknown> | null;
  }) {
    const prisma = {
      equipmentSyncRun: {
        findFirst: jest.fn().mockResolvedValue(overrides?.existingRun ?? null),
        create: jest.fn().mockResolvedValue({
          id: 'run-1',
          providerKey: 'mock-local',
          jobKind: EquipmentSyncJobKind.FULL,
          triggerType: EquipmentSyncTriggerType.ON_DEMAND,
          status: EquipmentSyncRunStatus.RUNNING,
          attempt: 1,
          maxAttempts: 3,
          retryBackoffMs: 30000,
          startedAt: new Date(),
        }),
      },
    };

    const registry = {
      getActiveProviderKey: jest.fn().mockReturnValue('mock-local'),
    };

    const configService = {
      get: jest.fn().mockImplementation((key: string, defaultValue: unknown) => {
        const values: Record<string, unknown> = {
          NODE_ENV: 'test',
          EQUIPMENT_PROVIDER_SYNC_ENABLED: false,
          EQUIPMENT_PROVIDER_SYNC_INTERVAL_SECONDS: 300,
          EQUIPMENT_PROVIDER_MAX_PAGE_SIZE: 200,
          EQUIPMENT_PROVIDER_MAX_PAGES_PER_RUN: 25,
          EQUIPMENT_PROVIDER_SYNC_RETRY_BACKOFF_MS: 30000,
          EQUIPMENT_PROVIDER_SYNC_MAX_ATTEMPTS: 3,
        };

        return key in values ? values[key] : defaultValue;
      }),
    };

    const service = new TelemetrySyncService(
      prisma as never,
      registry as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { logWithMeta: jest.fn() } as never,
      configService as never,
    );

    return { service, prisma };
  }

  it('returns existing running sync for provider to prevent overlap', async () => {
    const existing = {
      id: 'run-existing',
      providerKey: 'mock-local',
      status: EquipmentSyncRunStatus.RUNNING,
    };
    const { service, prisma } = createService({ existingRun: existing });

    const result = await service.triggerSync({
      providerKey: 'mock-local',
      jobKind: EquipmentSyncJobKind.TELEMETRY,
    });

    expect(result).toEqual(existing);
    expect(prisma.equipmentSyncRun.create).not.toHaveBeenCalled();
  });

  it('creates run and delegates to executeRun when no overlap exists', async () => {
    const { service, prisma } = createService();
    const executeRunSpy = jest
      .spyOn(service as any, 'executeRun')
      .mockResolvedValue({ id: 'run-1', status: EquipmentSyncRunStatus.SUCCEEDED } as any);

    const result = await service.triggerSync({
      providerKey: 'mock-local',
      jobKind: EquipmentSyncJobKind.FULL,
      triggerType: EquipmentSyncTriggerType.ON_DEMAND,
      requestedById: 'user-1',
    });

    expect(prisma.equipmentSyncRun.create).toHaveBeenCalledTimes(1);
    expect(executeRunSpy).toHaveBeenCalledWith('run-1');
    expect(result).toEqual({ id: 'run-1', status: EquipmentSyncRunStatus.SUCCEEDED });
  });
});
