import { ModuleManifest } from '../module-manifest.types';

export const adminScaffoldManifest: ModuleManifest = {
  key: 'admin_scaffold',
  displayName: 'Hybrid Admin Scaffold',
  version: '1.0.0',
  owner: 'Backoffice Platform Team',
  dependencies: ['auth', 'audit', 'domain-filters'],
  permissions: [
    'purchasing.purchase_orders.read',
    'purchasing.suppliers.write',
    'sales.orders.read',
    'sales.quotations.write',
    'domain_filters.read',
    'domain_filters.write',
  ],
  routes: [
    {
      method: 'GET',
      path: '/admin/scaffold/entities',
      description: 'List low-risk entities available to current user',
    },
    {
      method: 'GET',
      path: '/admin/scaffold/:entityKey',
      description: 'List records with persisted filter support',
    },
    {
      method: 'POST',
      path: '/admin/scaffold/:entityKey/validate',
      description: 'Run validation hooks without mutating data',
    },
    {
      method: 'POST',
      path: '/admin/scaffold/:entityKey',
      description: 'Create low-risk admin record with audit logging',
    },
    {
      method: 'PATCH',
      path: '/admin/scaffold/:entityKey/:recordId',
      description: 'Update low-risk admin record with audit logging',
    },
  ],
  seedRoutines: ['base-permissions'],
  migrationNotes: [
    'No datastore migration required. Reads/writes existing Supplier, QuoteBundleTemplate and DomainFilter tables.',
    'Validation hooks preserve Domain Filter DSL semantics and user/global scope constraints.',
  ],
};
