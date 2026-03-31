import { InstalledAssetsService } from '../../src/installed-assets/installed-assets.service';

describe('InstalledAssetsService replacement chain', () => {
  it('updates old/new serial history and asset serial link', async () => {
    const tx = {
      serialUnit: {
        update: jest.fn().mockResolvedValue({}),
      },
      installedAsset: {
        update: jest.fn().mockResolvedValue({}),
      },
      serialLocationHistory: {
        create: jest.fn().mockResolvedValue({}),
      },
      assetHistoryEvent: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    const prisma = {
      serialUnit: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            id: 'serial-old',
            serialNumber: 'SN-OLD',
            productId: 'product-1',
            currentLocationId: null,
          })
          .mockResolvedValueOnce({
            id: 'serial-new',
            serialNumber: 'SN-NEW',
            productId: 'product-1',
            currentLocationId: 'loc-1',
            status: 'IN_STOCK',
          }),
      },
      $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    };

    const service = new InstalledAssetsService(
      prisma as never,
      { log: jest.fn().mockResolvedValue(undefined) } as never,
      { next: jest.fn() } as never,
      { execute: jest.fn() } as never,
      { assertTransitionAllowed: jest.fn(), enforceAndRecord: jest.fn() } as never,
      {
        installedAssetWhere: jest.fn(),
        assertInstalledAssetAccess: jest.fn(),
        assertWorkOrderAccess: jest.fn(),
      } as never,
      { refreshGlobal: jest.fn() } as never,
    );

    jest.spyOn(service, 'getAsset').mockResolvedValue({
      id: 'asset-1',
      productId: 'product-1',
      serialUnitId: 'serial-old',
    } as never);

    await service.replaceAssetSerialChain(
      'asset-1',
      {
        newSerialUnitId: 'serial-new',
        reason: 'Failed unit replacement',
      },
      'actor-1',
      {
        id: 'actor-1',
        email: 'actor@example.com',
        fullName: 'Actor One',
        roles: ['ADMIN'],
        permissions: ['installed_assets.write'],
        tokenVersion: 1,
      },
    );

    expect(tx.serialUnit.update).toHaveBeenCalledTimes(2);
    expect(tx.installedAsset.update).toHaveBeenCalledWith({
      where: { id: 'asset-1' },
      data: {
        serialUnitId: 'serial-new',
      },
    });

    expect(tx.serialLocationHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          serialUnitId: 'serial-old',
          eventType: 'RETURN',
          referenceType: 'SERIAL_REPLACEMENT',
        }),
      }),
    );

    expect(tx.serialLocationHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          serialUnitId: 'serial-new',
          eventType: 'INSTALLATION',
          referenceType: 'SERIAL_REPLACEMENT',
        }),
      }),
    );
  });
});
