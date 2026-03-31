import { ModuleManifest } from '../module-manifest.types';

export const salesManifest: ModuleManifest = {
  key: 'sales',
  displayName: 'Sales',
  version: '1.0.0',
  owner: 'Commercial Operations',
  dependencies: ['crm', 'audit', 'common'],
  permissions: [
    'sales.quotations.write',
    'sales.quotations.approve',
    'sales.orders.read',
    'sales.orders.write',
  ],
  routes: [
    { method: 'POST', path: '/sales/quotations', description: 'Create quotation' },
    {
      method: 'POST',
      path: '/sales/quotations/:quotationId/submit',
      description: 'Submit quotation',
    },
    {
      method: 'POST',
      path: '/sales/quotations/:quotationId/approve',
      description: 'Approve quotation',
    },
    {
      method: 'POST',
      path: '/sales/quotations/:quotationId/convert-to-order',
      description: 'Convert quotation to sales order',
    },
    { method: 'GET', path: '/sales/quote-bundles', description: 'List quote bundle templates' },
    { method: 'GET', path: '/sales/orders', description: 'List sales orders' },
    { method: 'GET', path: '/sales/orders/:orderId', description: 'Get sales order detail' },
  ],
  seedRoutines: ['prisma/seed.ts#seedProducts', 'prisma/seed.ts#seedCustomers'],
  migrationNotes: ['Quotation and sales order statuses are controlled by explicit state machine rules.'],
};
