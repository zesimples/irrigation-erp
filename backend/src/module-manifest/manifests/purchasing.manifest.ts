import { ModuleManifest } from '../module-manifest.types';

export const purchasingManifest: ModuleManifest = {
  key: 'purchasing',
  displayName: 'Purchasing',
  version: '1.0.0',
  owner: 'Procurement Team',
  dependencies: ['inventory', 'audit', 'common'],
  permissions: [
    'purchasing.suppliers.write',
    'purchasing.purchase_orders.read',
    'purchasing.purchase_orders.write',
    'purchasing.receipts.write',
  ],
  routes: [
    { method: 'POST', path: '/purchasing/suppliers', description: 'Create supplier' },
    { method: 'POST', path: '/purchasing/purchase-orders', description: 'Create purchase order' },
    {
      method: 'POST',
      path: '/purchasing/purchase-orders/:purchaseOrderId/issue',
      description: 'Issue purchase order',
    },
    {
      method: 'POST',
      path: '/purchasing/purchase-orders/:purchaseOrderId/receive',
      description: 'Receive purchase order',
    },
    {
      method: 'GET',
      path: '/purchasing/reorder-recommendations',
      description: 'List predictive reorder recommendations',
    },
    { method: 'GET', path: '/purchasing/purchase-orders', description: 'List purchase orders' },
  ],
  seedRoutines: ['prisma/seed.ts#seedSuppliers'],
  migrationNotes: ['Goods receipt posting updates stock balances and serial traceability entries.'],
};
