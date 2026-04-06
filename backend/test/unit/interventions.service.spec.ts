import { BadRequestException, NotFoundException } from '@nestjs/common';
import { InterventionsService } from '../../src/interventions/interventions.service';

// Use string literals since new enums aren't yet in the generated Prisma client
const InterventionType = { PREVENTIVE: 'PREVENTIVE', CORRECTIVE: 'CORRECTIVE', ACCIDENT: 'ACCIDENT' } as const;
type InterventionType = typeof InterventionType[keyof typeof InterventionType];

describe('InterventionsService', () => {
  const asset = { id: 'asset-1', assetTag: 'TAG-001' };
  const workOrder = { id: 'wo-1', workOrderNumber: 'WO-001' };

  function buildService(options?: { assetExists?: boolean; woExists?: boolean }) {
    const prisma = {
      installedAsset: {
        findUnique: jest.fn().mockResolvedValue(
          options?.assetExists === false ? null : asset,
        ),
      },
      workOrder: {
        findUnique: jest.fn().mockResolvedValue(
          options?.woExists === false ? null : workOrder,
        ),
      },
      intervention: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'int-1', ...data, installedAsset: asset, workOrder, technician: null }),
        ),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      workOrderCloseReport: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    };
    const audit = { log: jest.fn() };
    return { service: new InterventionsService(prisma as never, audit as never), prisma };
  }

  describe('createIntervention — ACCIDENT validation', () => {
    const user = { id: 'user-1' } as never;

    it('rejects ACCIDENT without damageDescription', async () => {
      const { service } = buildService();
      await expect(
        service.createIntervention(
          {
            installedAssetId: 'asset-1',
            type: InterventionType.ACCIDENT,
            description: 'Something happened',
            attachments: ['photo.jpg'],
            // damageDescription omitted
          },
          user,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects ACCIDENT without attachments', async () => {
      const { service } = buildService();
      await expect(
        service.createIntervention(
          {
            installedAssetId: 'asset-1',
            type: InterventionType.ACCIDENT,
            description: 'Something happened',
            damageDescription: 'Front panel cracked',
            attachments: [], // empty array
          },
          user,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('accepts ACCIDENT with both damageDescription and attachments', async () => {
      const { service } = buildService();
      const result = await service.createIntervention(
        {
          installedAssetId: 'asset-1',
          type: InterventionType.ACCIDENT,
          description: 'Vehicle hit the sensor',
          damageDescription: 'Housing cracked, probe bent',
          attachments: ['damage1.jpg', 'damage2.jpg'],
        },
        user,
      );
      expect(result.id).toBe('int-1');
    });

    it('accepts PREVENTIVE without damage fields', async () => {
      const { service } = buildService();
      const result = await service.createIntervention(
        {
          installedAssetId: 'asset-1',
          type: InterventionType.PREVENTIVE,
          description: 'Routine inspection',
        },
        user,
      );
      expect(result.id).toBe('int-1');
    });

    it('throws NotFoundException when asset does not exist', async () => {
      const { service } = buildService({ assetExists: false });
      await expect(
        service.createIntervention(
          { installedAssetId: 'asset-1', type: InterventionType.CORRECTIVE, description: 'Test' },
          user,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
