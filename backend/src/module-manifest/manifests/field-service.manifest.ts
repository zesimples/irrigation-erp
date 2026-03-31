import { ModuleManifest } from '../module-manifest.types';

export const fieldServiceManifest: ModuleManifest = {
  key: 'field-service',
  displayName: 'Field Service',
  version: '1.0.0',
  owner: 'Field Operations Team',
  dependencies: ['crm', 'sales', 'installed-assets', 'audit', 'common'],
  permissions: [
    'field_service.work_orders.read',
    'field_service.work_orders.write',
    'field_service.assignments.write',
  ],
  routes: [
    { method: 'GET', path: '/field-service/work-orders', description: 'List work orders' },
    {
      method: 'GET',
      path: '/field-service/work-orders/:workOrderId',
      description: 'Get work order',
    },
    {
      method: 'GET',
      path: '/field-service/work-orders/:workOrderId/coverage',
      description: 'Warranty and service-contract coverage check',
    },
    { method: 'POST', path: '/field-service/work-orders', description: 'Create work order' },
    {
      method: 'POST',
      path: '/field-service/work-orders/service-contracts',
      description: 'Create service contract',
    },
    {
      method: 'GET',
      path: '/field-service/work-orders/service-contracts/list',
      description: 'List service contracts',
    },
  ],
  seedRoutines: ['prisma/seed.ts#seedTechnicians'],
  migrationNotes: [
    'Work order assignment and execution must follow controlled lifecycle transitions.',
    'Service contract visit consumption is tracked on work order completion.',
  ],
};
