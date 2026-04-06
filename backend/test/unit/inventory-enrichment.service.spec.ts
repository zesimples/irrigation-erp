import { NotFoundException } from '@nestjs/common';
import { InventoryEnrichmentService } from '../../src/inventory-enrichment/inventory-enrichment.service';

describe('InventoryEnrichmentService', () => {
  const mockProduct = {
    id: 'prod-1',
    sku: 'SKU-001',
    name: 'Flow Sensor',
    manufacturer: null,
    oemModel: null,
    leadTimeDays: null,
  };

  function buildService(productOverride?: Partial<typeof mockProduct> | null) {
    const product = productOverride === null ? null : { ...mockProduct, ...productOverride };
    const prisma = {
      product: {
        findUnique: jest.fn().mockResolvedValue(product),
        findMany: jest.fn().mockResolvedValue(product ? [product] : []),
        update: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ ...product, ...data }),
        ),
      },
      stockAlert: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    const audit = { log: jest.fn() };
    return {
      service: new InventoryEnrichmentService(prisma as never, audit as never),
      prisma,
    };
  }

  it('throws NotFoundException when product does not exist', async () => {
    const { service } = buildService(null);
    await expect(service.getProduct('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('computes marginPct as null when no purchase/selling price present', async () => {
    const { service } = buildService();
    const result = await service.getProduct('prod-1');
    expect(result.marginPct).toBeNull();
  });

  it('computes marginPct correctly when numeric prices present', async () => {
    const { service } = buildService({
      purchasePrice: 80,
      sellingPrice: 100,
    } as never);
    const result = await service.getProduct('prod-1');
    // (100-80)/100 * 100 = 20%
    expect(result.marginPct).toBeCloseTo(20);
  });

  it('updates enrichment fields and returns updated product', async () => {
    const { service, prisma } = buildService();
    const user = { id: 'user-1' } as never;
    await service.updateEnrichment('prod-1', { manufacturer: 'Acme', leadTimeDays: 14 }, user);
    expect(prisma.product.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'prod-1' },
        data: expect.objectContaining({ manufacturer: 'Acme', leadTimeDays: 14 }),
      }),
    );
  });
});
