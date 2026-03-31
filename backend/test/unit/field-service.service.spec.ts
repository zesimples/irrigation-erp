import { BadRequestException } from '@nestjs/common';
import { FieldServiceService } from '../../src/field-service/field-service.service';

describe('FieldServiceService', () => {
  it('rejects generic completion for installation work orders', async () => {
    const prisma = {
      workOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wo-1',
          type: 'INSTALLATION',
          status: 'ASSIGNED',
        }),
      },
    };

    const audit = {
      log: jest.fn(),
    };

    const documentNumberService = {
      next: jest.fn().mockResolvedValue('WO-202603-000001'),
    };

    const service = new FieldServiceService(
      prisma as never,
      audit as never,
      documentNumberService as never,
      {
        assertTransitionAllowed: jest.fn(),
        enforceAndRecord: jest.fn(),
      } as never,
      {
        resolveWhere: jest.fn().mockResolvedValue(undefined),
      } as never,
      {
        assertWorkOrderAccess: jest.fn(),
        workOrderWhere: jest.fn().mockReturnValue(undefined),
      } as never,
      {
        refreshGlobal: jest.fn(),
      } as never,
    );

    await expect(
      service.completeMaintenanceOrRepair('wo-1', {}, 'actor-1'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.workOrder.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'wo-1' },
      }),
    );
  });
});
