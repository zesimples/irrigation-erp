import {
  CustomerStatus,
  Prisma,
  PrismaClient,
  QuotationStatus,
  SalesOrderStatus,
  WorkOrderStatus,
} from '@prisma/client';

export interface UatScenarioResult {
  customerIds: string[];
  quotationIds: string[];
  salesOrderIds: string[];
  workOrderIds: string[];
  purchaseOrderIds: string[];
}

export function deterministicGenerator(seed: number) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return Math.abs(state >>> 0);
  };
}

export async function seedUatScenario(
  prisma: PrismaClient,
  options?: { seed?: number; actorId?: string; technicianId?: string },
): Promise<UatScenarioResult> {
  const actorId = options?.actorId ?? '11111111-1111-1111-1111-111111111111';
  const technicianId = options?.technicianId ?? '55555555-5555-5555-5555-555555555555';
  const next = deterministicGenerator(options?.seed ?? 20260327);

  const products = await prisma.product.findMany({
    orderBy: { sku: 'asc' },
    take: 3,
  });

  const warehouse = await prisma.warehouse.findFirst({
    where: { code: 'MAIN' },
    include: { defaultLocation: true },
  });

  const supplier = await prisma.supplier.findFirst({ where: { code: 'SUP-IBERIA-01' } });

  if (!warehouse || !warehouse.defaultLocation || !supplier || products.length < 2) {
    throw new Error('Factory precondition failed: missing warehouse/supplier/products from base seed');
  }

  const customerIds: string[] = [];
  const quotationIds: string[] = [];
  const salesOrderIds: string[] = [];
  const workOrderIds: string[] = [];
  const purchaseOrderIds: string[] = [];

  for (let idx = 1; idx <= 3; idx += 1) {
    const code = `CUST-UAT-${String(idx).padStart(3, '0')}`;
    const customer = await prisma.customer.upsert({
      where: { code },
      update: {
        legalName: `UAT Farm ${idx}`,
        email: `uat${idx}@farm.local`,
        status: CustomerStatus.ACTIVE,
      },
      create: {
        code,
        legalName: `UAT Farm ${idx}`,
        email: `uat${idx}@farm.local`,
        phone: `+351910000${idx}${idx}`,
        status: CustomerStatus.ACTIVE,
        createdById: actorId,
      },
    });

    customerIds.push(customer.id);

    await prisma.customerSite.upsert({
      where: {
        customerId_siteCode: {
          customerId: customer.id,
          siteCode: `UAT-SITE-${idx}`,
        },
      },
      update: {
        siteName: `UAT Site ${idx}`,
        irrigationType: idx % 2 === 0 ? 'SPRINKLER' : 'DRIP',
      },
      create: {
        customerId: customer.id,
        siteCode: `UAT-SITE-${idx}`,
        siteName: `UAT Site ${idx}`,
        irrigationType: idx % 2 === 0 ? 'SPRINKLER' : 'DRIP',
      },
    });
  }

  const scenarioCustomerId = customerIds[0];
  const scenarioSite = await prisma.customerSite.findFirstOrThrow({
    where: { customerId: scenarioCustomerId },
    orderBy: { createdAt: 'asc' },
  });

  const quoteNumber = `QT-UAT-${next().toString().slice(0, 6)}`;
  const quotation = await prisma.quotation.upsert({
    where: { quotationNumber: quoteNumber },
    update: {
      status: QuotationStatus.APPROVED,
      customerId: scenarioCustomerId,
      siteId: scenarioSite.id,
      currency: 'EUR',
      validUntil: new Date(Date.now() + 7 * 86400_000),
      totalNet: new Prisma.Decimal(1500),
      totalTax: new Prisma.Decimal(345),
      totalGross: new Prisma.Decimal(1845),
      approvedById: actorId,
    },
    create: {
      quotationNumber: quoteNumber,
      customerId: scenarioCustomerId,
      siteId: scenarioSite.id,
      status: QuotationStatus.APPROVED,
      currency: 'EUR',
      validUntil: new Date(Date.now() + 7 * 86400_000),
      totalNet: new Prisma.Decimal(1500),
      totalTax: new Prisma.Decimal(345),
      totalGross: new Prisma.Decimal(1845),
      createdById: actorId,
      approvedById: actorId,
      items: {
        create: [
          {
            productId: products[0].id,
            quantity: 2,
            unitPrice: new Prisma.Decimal(500),
            taxRate: new Prisma.Decimal(23),
            discountPct: new Prisma.Decimal(0),
            lineTotal: new Prisma.Decimal(1230),
            descriptionSnapshot: `${products[0].sku} · ${products[0].name}`,
          },
          {
            productId: products[1].id,
            quantity: 1,
            unitPrice: new Prisma.Decimal(270),
            taxRate: new Prisma.Decimal(23),
            discountPct: new Prisma.Decimal(0),
            lineTotal: new Prisma.Decimal(615),
            descriptionSnapshot: `${products[1].sku} · ${products[1].name}`,
          },
        ],
      },
    },
  });

  quotationIds.push(quotation.id);

  const orderNumber = `SO-UAT-${next().toString().slice(0, 6)}`;
  const salesOrder = await prisma.salesOrder.upsert({
    where: { orderNumber },
    update: {
      customerId: scenarioCustomerId,
      siteId: scenarioSite.id,
      quotationId: quotation.id,
      status: SalesOrderStatus.RESERVED,
      currency: 'EUR',
      totalNet: new Prisma.Decimal(1500),
      totalTax: new Prisma.Decimal(345),
      totalGross: new Prisma.Decimal(1845),
      createdById: actorId,
    },
    create: {
      orderNumber,
      quotationId: quotation.id,
      customerId: scenarioCustomerId,
      siteId: scenarioSite.id,
      status: SalesOrderStatus.RESERVED,
      currency: 'EUR',
      totalNet: new Prisma.Decimal(1500),
      totalTax: new Prisma.Decimal(345),
      totalGross: new Prisma.Decimal(1845),
      createdById: actorId,
    },
  });

  salesOrderIds.push(salesOrder.id);

  const orderItems = await prisma.salesOrderItem.findMany({ where: { salesOrderId: salesOrder.id } });
  if (orderItems.length === 0) {
    await prisma.salesOrderItem.createMany({
      data: [
        {
          salesOrderId: salesOrder.id,
          productId: products[0].id,
          quantityOrdered: 2,
          quantityReserved: 2,
          quantityInstalled: 0,
          unitPrice: new Prisma.Decimal(500),
          taxRate: new Prisma.Decimal(23),
          lineTotal: new Prisma.Decimal(1230),
        },
        {
          salesOrderId: salesOrder.id,
          productId: products[1].id,
          quantityOrdered: 1,
          quantityReserved: 1,
          quantityInstalled: 0,
          unitPrice: new Prisma.Decimal(270),
          taxRate: new Prisma.Decimal(23),
          lineTotal: new Prisma.Decimal(615),
        },
      ],
    });
  }

  const workOrderNumber = `WO-UAT-${next().toString().slice(0, 6)}`;
  const workOrder = await prisma.workOrder.upsert({
    where: { workOrderNumber },
    update: {
      type: 'INSTALLATION',
      customerId: scenarioCustomerId,
      siteId: scenarioSite.id,
      salesOrderId: salesOrder.id,
      status: WorkOrderStatus.ASSIGNED,
      assignedTechnicianId: technicianId,
      description: 'UAT deterministic installation work order',
      priority: 'HIGH',
    },
    create: {
      workOrderNumber,
      type: 'INSTALLATION',
      customerId: scenarioCustomerId,
      siteId: scenarioSite.id,
      salesOrderId: salesOrder.id,
      status: WorkOrderStatus.ASSIGNED,
      assignedTechnicianId: technicianId,
      description: 'UAT deterministic installation work order',
      priority: 'HIGH',
    },
  });

  workOrderIds.push(workOrder.id);

  const purchaseOrderNumber = `PO-UAT-${next().toString().slice(0, 6)}`;
  const purchaseOrder = await prisma.purchaseOrder.upsert({
    where: { poNumber: purchaseOrderNumber },
    update: {
      supplierId: supplier.id,
      warehouseId: warehouse.id,
      status: 'ISSUED',
      expectedDate: new Date(Date.now() + 5 * 86400_000),
      createdById: actorId,
    },
    create: {
      poNumber: purchaseOrderNumber,
      supplierId: supplier.id,
      warehouseId: warehouse.id,
      status: 'ISSUED',
      expectedDate: new Date(Date.now() + 5 * 86400_000),
      createdById: actorId,
      items: {
        create: [
          {
            productId: products[0].id,
            quantityOrdered: 2,
            unitCost: new Prisma.Decimal(310),
          },
        ],
      },
    },
  });

  purchaseOrderIds.push(purchaseOrder.id);

  return {
    customerIds,
    quotationIds,
    salesOrderIds,
    workOrderIds,
    purchaseOrderIds,
  };
}
