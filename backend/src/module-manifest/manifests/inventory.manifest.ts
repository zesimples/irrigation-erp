import { ModuleManifest } from '../module-manifest.types';

export const inventoryManifest: ModuleManifest = {
  key: 'inventory',
  displayName: 'Inventory',
  version: '1.0.0',
  owner: 'Supply Chain Team',
  dependencies: ['audit', 'common', 'sales'],
  permissions: [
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
  ],
  routes: [
    { method: 'GET', path: '/inventory/balances', description: 'List stock balances' },
    { method: 'GET', path: '/inventory/alerts', description: 'List stock alerts' },
    { method: 'GET', path: '/inventory/locations', description: 'List stock locations' },
    {
      method: 'POST',
      path: '/inventory/sales-orders/:salesOrderId/reserve',
      description: 'Reserve stock for a sales order',
    },
  ],
  seedRoutines: ['prisma/seed.ts#seedWarehouseAndLocations', 'prisma/seed.ts#seedInventoryBalances'],
  migrationNotes: ['Low-stock alerts and location traceability are maintained through stock movements.'],
};
