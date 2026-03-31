import * as bcrypt from 'bcrypt';
import { PrismaClient, ProductCategory, StockLocationType } from '@prisma/client';
import { seedUatScenario } from './factories/uat-scenario.factory';

const prisma = new PrismaClient();

const permissions = [
  'crm.customers.read',
  'crm.customers.write',
  'sales.quotations.write',
  'sales.quotations.approve',
  'sales.orders.read',
  'sales.orders.write',
  'inventory.products.write',
  'inventory.warehouses.write',
  'inventory.locations.read',
  'inventory.locations.write',
  'inventory.stock.read',
  'inventory.stock.write',
  'inventory.reservations.write',
  'inventory.transfers.write',
  'inventory.reorder_rules.write',
  'inventory.alerts.read',
  'inventory.alerts.ack',
  'inventory.serials.return',
  'installed_assets.read',
  'installed_assets.write',
  'field_service.work_orders.read',
  'field_service.work_orders.write',
  'field_service.assignments.write',
  'purchasing.suppliers.write',
  'purchasing.purchase_orders.read',
  'purchasing.purchase_orders.write',
  'purchasing.receipts.write',
  'activities.read',
  'activities.write',
  'timeline.read',
  'timeline.write',
  'domain_filters.read',
  'domain_filters.write',
  'platform.modules.read',
  'platform.transitions.read',
  'dashboard.read',
  'dashboard.refresh',
  'telemetry.read',
  'telemetry.write',
  'jobs.read',
  'jobs.write',
  'upgrades.read',
  'upgrades.execute',
  'workflows.core_flow.execute',
];

const rolePermissions: Record<string, string[]> = {
  ADMIN: permissions,
  SALES_MANAGER: [
    'crm.customers.read',
    'crm.customers.write',
    'sales.quotations.write',
    'sales.quotations.approve',
    'sales.orders.read',
    'sales.orders.write',
    'activities.read',
    'activities.write',
    'timeline.read',
    'timeline.write',
    'domain_filters.read',
    'dashboard.read',
    'workflows.core_flow.execute',
  ],
  INVENTORY_MANAGER: [
    'inventory.products.write',
    'inventory.warehouses.write',
    'inventory.locations.read',
    'inventory.locations.write',
    'inventory.stock.read',
    'inventory.stock.write',
    'inventory.reservations.write',
    'inventory.transfers.write',
    'inventory.reorder_rules.write',
    'inventory.alerts.read',
    'inventory.alerts.ack',
    'inventory.serials.return',
    'sales.orders.read',
    'domain_filters.read',
    'dashboard.read',
  ],
  FIELD_COORDINATOR: [
    'field_service.work_orders.read',
    'field_service.work_orders.write',
    'field_service.assignments.write',
    'installed_assets.read',
    'installed_assets.write',
    'sales.orders.read',
    'activities.read',
    'activities.write',
    'timeline.read',
    'timeline.write',
    'domain_filters.read',
    'dashboard.read',
    'telemetry.read',
  ],
  TECHNICIAN: [
    'field_service.work_orders.read',
    'field_service.work_orders.write',
    'installed_assets.read',
    'activities.read',
    'activities.write',
    'timeline.read',
    'timeline.write',
    'dashboard.read',
    'telemetry.read',
  ],
  PURCHASING_MANAGER: [
    'purchasing.suppliers.write',
    'purchasing.purchase_orders.read',
    'purchasing.purchase_orders.write',
    'purchasing.receipts.write',
    'inventory.stock.read',
    'domain_filters.read',
    'dashboard.read',
  ],
};

async function main() {
  const passwordHash = await bcrypt.hash('ChangeMe123!', 10);

  for (const code of permissions) {
    await prisma.permission.upsert({
      where: { code },
      update: { description: code },
      create: { code, description: code },
    });
  }

  for (const roleCode of Object.keys(rolePermissions)) {
    const role = await prisma.role.upsert({
      where: { code: roleCode },
      update: { name: roleCode },
      create: { code: roleCode, name: roleCode },
    });

    for (const permissionCode of rolePermissions[roleCode]) {
      const permission = await prisma.permission.findUniqueOrThrow({
        where: { code: permissionCode },
      });

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId: permission.id,
        },
      });
    }
  }

  const users = [
    {
      id: '11111111-1111-1111-1111-111111111111',
      email: 'admin@irri-erp.local',
      fullName: 'System Admin',
      role: 'ADMIN',
    },
    {
      id: '22222222-2222-2222-2222-222222222222',
      email: 'sales@irri-erp.local',
      fullName: 'Sales Manager',
      role: 'SALES_MANAGER',
    },
    {
      id: '33333333-3333-3333-3333-333333333333',
      email: 'inventory@irri-erp.local',
      fullName: 'Inventory Manager',
      role: 'INVENTORY_MANAGER',
    },
    {
      id: '44444444-4444-4444-4444-444444444444',
      email: 'field@irri-erp.local',
      fullName: 'Field Coordinator',
      role: 'FIELD_COORDINATOR',
    },
    {
      id: '55555555-5555-5555-5555-555555555555',
      email: 'tech.ana@irri-erp.local',
      fullName: 'Ana Technician',
      role: 'TECHNICIAN',
    },
    {
      id: '66666666-6666-6666-6666-666666666666',
      email: 'purchasing@irri-erp.local',
      fullName: 'Purchasing Manager',
      role: 'PURCHASING_MANAGER',
    },
  ];

  for (const userData of users) {
    const user = await prisma.user.upsert({
      where: { email: userData.email },
      update: {
        fullName: userData.fullName,
        active: true,
      },
      create: {
        id: userData.id,
        email: userData.email,
        fullName: userData.fullName,
        passwordHash,
      },
    });

    const role = await prisma.role.findUniqueOrThrow({
      where: { code: userData.role },
    });

    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: user.id,
          roleId: role.id,
        },
      },
      update: {},
      create: {
        userId: user.id,
        roleId: role.id,
      },
    });
  }

  await prisma.technicianProfile.upsert({
    where: { userId: '55555555-5555-5555-5555-555555555555' },
    update: {
      skillLevel: 'SENIOR',
      certifications: 'Pump Calibration, Fertigation Controllers',
    },
    create: {
      userId: '55555555-5555-5555-5555-555555555555',
      skillLevel: 'SENIOR',
      certifications: 'Pump Calibration, Fertigation Controllers',
    },
  });

  const mainWarehouse = await prisma.warehouse.upsert({
    where: { code: 'MAIN' },
    update: {
      name: 'Main Warehouse',
      location: 'Leiria',
    },
    create: {
      code: 'MAIN',
      name: 'Main Warehouse',
      location: 'Leiria',
    },
  });

  const mainWarehouseLocation = await prisma.stockLocation.upsert({
    where: { warehouseId: mainWarehouse.id },
    update: {
      code: 'WH-MAIN',
      name: 'Main Warehouse Stock',
      type: StockLocationType.WAREHOUSE,
      active: true,
    },
    create: {
      code: 'WH-MAIN',
      name: 'Main Warehouse Stock',
      type: StockLocationType.WAREHOUSE,
      warehouseId: mainWarehouse.id,
    },
  });

  await prisma.stockLocation.upsert({
    where: { code: 'VAN-ANA' },
    update: {
      name: 'Ana Technician Van',
      type: StockLocationType.TECHNICIAN_VAN,
      technicianUserId: '55555555-5555-5555-5555-555555555555',
      active: true,
    },
    create: {
      code: 'VAN-ANA',
      name: 'Ana Technician Van',
      type: StockLocationType.TECHNICIAN_VAN,
      technicianUserId: '55555555-5555-5555-5555-555555555555',
    },
  });

  const products = [
    {
      sku: 'CTRL-IRR-900',
      name: 'Irrigation Controller 900',
      category: ProductCategory.EQUIPMENT,
      unitOfMeasure: 'unit',
      requiresSerial: true,
      reorderPoint: 3,
    },
    {
      sku: 'PUMP-HP5',
      name: 'High Pressure Pump 5HP',
      category: ProductCategory.EQUIPMENT,
      unitOfMeasure: 'unit',
      requiresSerial: true,
      reorderPoint: 2,
    },
    {
      sku: 'VALVE-DRIP-32',
      name: '32mm Drip Valve',
      category: ProductCategory.COMPONENT,
      unitOfMeasure: 'unit',
      requiresSerial: false,
      reorderPoint: 30,
    },
    {
      sku: 'SENSOR-SM100',
      name: 'Soil Moisture Sensor SM100',
      category: ProductCategory.EQUIPMENT,
      unitOfMeasure: 'unit',
      requiresSerial: true,
      reorderPoint: 10,
    },
  ];

  for (const productData of products) {
    const product = await prisma.product.upsert({
      where: { sku: productData.sku },
      update: productData,
      create: productData,
    });

    const qty = product.requiresSerial ? 6 : 120;

    await prisma.inventoryBalance.upsert({
      where: {
        productId_locationId: {
          productId: product.id,
          locationId: mainWarehouseLocation.id,
        },
      },
      update: {
        quantityOnHand: qty,
        quantityReserved: 0,
        warehouseId: mainWarehouse.id,
      },
      create: {
        productId: product.id,
        warehouseId: mainWarehouse.id,
        locationId: mainWarehouseLocation.id,
        quantityOnHand: qty,
        quantityReserved: 0,
      },
    });

    if (product.requiresSerial) {
      for (let i = 1; i <= qty; i += 1) {
        const serial = `${product.sku}-SN-${String(i).padStart(4, '0')}`;
        await prisma.serialUnit.upsert({
          where: { serialNumber: serial },
          update: {
            productId: product.id,
            warehouseId: mainWarehouse.id,
            currentLocationId: mainWarehouseLocation.id,
            status: 'IN_STOCK',
            salesOrderItemId: null,
          },
          create: {
            serialNumber: serial,
            productId: product.id,
            warehouseId: mainWarehouse.id,
            currentLocationId: mainWarehouseLocation.id,
            status: 'IN_STOCK',
          },
        });
      }
    }
  }

  const customer = await prisma.customer.upsert({
    where: { code: 'CUST-AGRO-LIS-001' },
    update: {
      legalName: 'Agro Vale do Lis Lda',
      email: 'operacoes@agrovalelis.pt',
      phone: '+351244123123',
      status: 'ACTIVE',
      createdById: '11111111-1111-1111-1111-111111111111',
    },
    create: {
      code: 'CUST-AGRO-LIS-001',
      legalName: 'Agro Vale do Lis Lda',
      vatNumber: 'PT508123456',
      email: 'operacoes@agrovalelis.pt',
      phone: '+351244123123',
      status: 'ACTIVE',
      billingAddress: {
        line1: 'Rua Central 15',
        postalCode: '2400-001',
        city: 'Leiria',
        country: 'PT',
      },
      createdById: '11111111-1111-1111-1111-111111111111',
    },
  });

  await prisma.customerSite.upsert({
    where: {
      customerId_siteCode: {
        customerId: customer.id,
        siteCode: 'NORTH-01',
      },
    },
    update: {
      siteName: 'North Drip Pilot Area',
      irrigationType: 'DRIP',
      active: true,
    },
    create: {
      customerId: customer.id,
      siteCode: 'NORTH-01',
      siteName: 'North Drip Pilot Area',
      address: {
        line1: 'Estrada do Norte',
        city: 'Santarém',
        country: 'PT',
      },
      irrigationType: 'DRIP',
      active: true,
    },
  });

  await prisma.customerContact.upsert({
    where: {
      id: '77777777-7777-7777-7777-777777777777',
    },
    update: {
      customerId: customer.id,
      fullName: 'Rui Pereira',
      email: 'rui.pereira@agrovalelis.pt',
      phone: '+351933400500',
      jobTitle: 'Farm Operations Director',
      isPrimary: true,
    },
    create: {
      id: '77777777-7777-7777-7777-777777777777',
      customerId: customer.id,
      fullName: 'Rui Pereira',
      email: 'rui.pereira@agrovalelis.pt',
      phone: '+351933400500',
      jobTitle: 'Farm Operations Director',
      isPrimary: true,
    },
  });

  const northSite = await prisma.customerSite.findUniqueOrThrow({
    where: {
      customerId_siteCode: {
        customerId: customer.id,
        siteCode: 'NORTH-01',
      },
    },
  });

  await prisma.serviceContract.upsert({
    where: { contractNumber: 'SC-AGRO-2026-001' },
    update: {
      customerId: customer.id,
      siteId: northSite.id,
      status: 'ACTIVE',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T23:59:59.000Z'),
      includedVisits: 12,
    },
    create: {
      contractNumber: 'SC-AGRO-2026-001',
      customerId: customer.id,
      siteId: northSite.id,
      status: 'ACTIVE',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T23:59:59.000Z'),
      includedVisits: 12,
      consumedVisits: 0,
      terms: {
        responseWindowHours: 24,
        includesTelemetryChecks: true,
      },
    },
  });

  const [controllerProduct, valveProduct, sensorProduct] = await Promise.all([
    prisma.product.findUniqueOrThrow({ where: { sku: 'CTRL-IRR-900' } }),
    prisma.product.findUniqueOrThrow({ where: { sku: 'VALVE-DRIP-32' } }),
    prisma.product.findUniqueOrThrow({ where: { sku: 'SENSOR-SM100' } }),
  ]);

  const starterBundle = await prisma.quoteBundleTemplate.upsert({
    where: { code: 'IRRI-STARTER-DRIP' },
    update: {
      name: 'Drip Starter Package',
      description: 'Controller + valves for small pilot drip zones',
      currency: 'EUR',
      active: true,
    },
    create: {
      code: 'IRRI-STARTER-DRIP',
      name: 'Drip Starter Package',
      description: 'Controller + valves for small pilot drip zones',
      currency: 'EUR',
      active: true,
    },
  });

  await prisma.quoteBundleTemplateItem.deleteMany({ where: { bundleId: starterBundle.id } });

  await prisma.quoteBundleTemplateItem.createMany({
    data: [
      {
        bundleId: starterBundle.id,
        productId: controllerProduct.id,
        quantity: 1,
        unitPrice: 1450,
        taxRate: 23,
        discountPct: 0,
      },
      {
        bundleId: starterBundle.id,
        productId: valveProduct.id,
        quantity: 10,
        unitPrice: 24,
        taxRate: 23,
        discountPct: 5,
      },
      {
        bundleId: starterBundle.id,
        productId: sensorProduct.id,
        quantity: 2,
        unitPrice: 215,
        taxRate: 23,
        discountPct: 0,
      },
    ],
  });

  await prisma.telemetryRetentionPolicy.upsert({
    where: { providerKey: 'mock-local' },
    update: {
      enabled: true,
      rawRetentionDays: 30,
      normalizedRetentionDays: 365,
    },
    create: {
      providerKey: 'mock-local',
      enabled: true,
      rawRetentionDays: 30,
      normalizedRetentionDays: 365,
    },
  });

  await prisma.telemetryAlertRule.upsert({
    where: { code: 'DEFAULT_STATION_HEALTH' },
    update: {
      name: 'Default station health',
      enabled: true,
      equipmentType: 'STATION',
      noDataTimeoutMinutes: 45,
      batteryLowThreshold: 20,
      signalLowThreshold: 25,
    },
    create: {
      code: 'DEFAULT_STATION_HEALTH',
      name: 'Default station health',
      enabled: true,
      equipmentType: 'STATION',
      noDataTimeoutMinutes: 45,
      batteryLowThreshold: 20,
      signalLowThreshold: 25,
    },
  });

  await prisma.telemetryAlertRule.upsert({
    where: { code: 'DEFAULT_SOIL_PROBE' },
    update: {
      name: 'Default soil probe range',
      enabled: true,
      equipmentType: 'SOIL_PROBE',
      noDataTimeoutMinutes: 60,
      batteryLowThreshold: 20,
      signalLowThreshold: 20,
      sensorMetricKey: 'moisturePct',
      sensorMinValue: 10,
      sensorMaxValue: 45,
      sensorDriftThreshold: 10,
    },
    create: {
      code: 'DEFAULT_SOIL_PROBE',
      name: 'Default soil probe range',
      enabled: true,
      equipmentType: 'SOIL_PROBE',
      noDataTimeoutMinutes: 60,
      batteryLowThreshold: 20,
      signalLowThreshold: 20,
      sensorMetricKey: 'moisturePct',
      sensorMinValue: 10,
      sensorMaxValue: 45,
      sensorDriftThreshold: 10,
    },
  });

  await prisma.supplier.upsert({
    where: { code: 'SUP-IBERIA-01' },
    update: {
      name: 'Iberia Irrigation Components SA',
      email: 'sales@iberia-irrigation.es',
      phone: '+34910020030',
      active: true,
    },
    create: {
      code: 'SUP-IBERIA-01',
      name: 'Iberia Irrigation Components SA',
      email: 'sales@iberia-irrigation.es',
      phone: '+34910020030',
      active: true,
    },
  });

  const uatScenario = await seedUatScenario(prisma, {
    seed: 20260327,
    actorId: '11111111-1111-1111-1111-111111111111',
    technicianId: '55555555-5555-5555-5555-555555555555',
  });

  // eslint-disable-next-line no-console
  console.log('Deterministic UAT scenario:', uatScenario);

  // eslint-disable-next-line no-console
  console.log('Seed completed successfully.');
}

main()
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
