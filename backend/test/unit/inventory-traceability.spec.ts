import { InventoryService } from '../../src/inventory/inventory.service';

describe('InventoryService traceability', () => {
  it('records serial location history during warehouse -> van transfer', async () => {
    const tx = {
      stockLocation: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ id: 'loc-wh', warehouseId: 'wh-1' })
          .mockResolvedValueOnce({ id: 'loc-van', warehouseId: null }),
      },
      product: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'prod-1',
          sku: 'CTRL-IRR-900',
          requiresSerial: true,
          reorderPoint: 2,
        }),
      },
      inventoryTransfer: {
        create: jest.fn().mockResolvedValue({ id: 'trf-1' }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'trf-1' }),
      },
      inventoryBalance: {
        findUnique: jest.fn().mockResolvedValue({
          quantityOnHand: 5,
          quantityReserved: 0,
        }),
        update: jest.fn().mockResolvedValue({}),
        upsert: jest.fn().mockResolvedValue({}),
      },
      serialUnit: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'serial-1',
            serialNumber: 'SN-1',
          },
        ]),
        update: jest.fn().mockResolvedValue({}),
      },
      inventoryTransferLine: {
        create: jest.fn().mockResolvedValue({}),
      },
      stockMovement: {
        create: jest.fn().mockResolvedValue({}),
      },
      serialLocationHistory: {
        create: jest.fn().mockResolvedValue({}),
      },
      stockReorderRule: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      stockAlert: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };

    const prisma = {
      $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    };

    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const documentNumberService = {
      next: jest.fn().mockResolvedValue('TRF-202603-000001'),
    };
    const idempotencyService = {
      execute: jest.fn(async (params: { execute: () => Promise<unknown> }) =>
        params.execute(),
      ),
    };

    const service = new InventoryService(
      prisma as never,
      auditService as never,
      documentNumberService as never,
      idempotencyService as never,
      {
        assertTransitionAllowed: jest.fn(),
        enforceAndRecord: jest.fn(),
      } as never,
      {
        resolveWhere: jest.fn().mockResolvedValue(undefined),
      } as never,
      {
        inventoryBalanceWhere: jest.fn().mockReturnValue(undefined),
      } as never,
      {
        refreshGlobal: jest.fn().mockResolvedValue(undefined),
      } as never,
    );

    await service.createTransfer(
      {
        fromLocationId: 'loc-wh',
        toLocationId: 'loc-van',
        lines: [
          {
            productId: 'prod-1',
            quantity: 1,
            serialUnitIds: ['serial-1'],
          },
        ],
      },
      'actor-1',
      'idem-key-1',
    );

    expect(tx.serialLocationHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          serialUnitId: 'serial-1',
          fromLocationId: 'loc-wh',
          toLocationId: 'loc-van',
          eventType: 'TRANSFER',
        }),
      }),
    );

    expect(tx.serialUnit.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'serial-1' },
        data: expect.objectContaining({
          currentLocationId: 'loc-van',
        }),
      }),
    );
  });
});
