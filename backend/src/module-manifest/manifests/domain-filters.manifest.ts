import { ModuleManifest } from '../module-manifest.types';

export const domainFiltersManifest: ModuleManifest = {
  key: 'domain-filters',
  displayName: 'Domain Filters',
  version: '1.0.0',
  owner: 'Platform Team',
  dependencies: ['auth'],
  permissions: ['domain_filters.read', 'domain_filters.write'],
  routes: [
    { method: 'GET', path: '/domain-filters', description: 'List saved domain filters' },
    { method: 'POST', path: '/domain-filters', description: 'Create domain filter' },
  ],
  seedRoutines: [],
  migrationNotes: ['Stored domain filter definitions are validated against allowlisted DSL.'],
};
