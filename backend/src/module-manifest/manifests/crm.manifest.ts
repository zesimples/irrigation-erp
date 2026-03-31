import { ModuleManifest } from '../module-manifest.types';

export const crmManifest: ModuleManifest = {
  key: 'crm',
  displayName: 'CRM',
  version: '1.0.0',
  owner: 'Customer Success Team',
  dependencies: ['audit', 'common'],
  permissions: ['crm.customers.read', 'crm.customers.write'],
  routes: [
    { method: 'GET', path: '/crm/customers', description: 'List customers' },
    { method: 'GET', path: '/crm/customers/:customerId', description: 'Get customer' },
    { method: 'POST', path: '/crm/customers', description: 'Create customer' },
    {
      method: 'POST',
      path: '/crm/customers/:customerId/sites',
      description: 'Create customer site',
    },
    {
      method: 'POST',
      path: '/crm/customers/:customerId/contacts',
      description: 'Create customer contact',
    },
  ],
  seedRoutines: ['prisma/seed.ts#seedCustomers'],
  migrationNotes: ['Customer/site/contact base models created in init migration.'],
};
