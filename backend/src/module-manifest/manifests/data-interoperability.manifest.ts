import { ModuleManifest } from '../module-manifest.types';

export const dataInteroperabilityManifest: ModuleManifest = {
  key: 'data_interoperability',
  displayName: 'Office Data Interoperability',
  version: '1.0.0',
  owner: 'Integration Team',
  dependencies: ['auth', 'crm', 'sales', 'purchasing'],
  permissions: ['platform.modules.read'],
  routes: [
    {
      method: 'GET',
      path: '/interoperability/adapters',
      description: 'List available import/export datasets and schemas',
    },
    {
      method: 'GET',
      path: '/interoperability/:dataset/export',
      description: 'Export normalized office dataset snapshot',
    },
    {
      method: 'POST',
      path: '/interoperability/:dataset/import/validate',
      description: 'Run dry-run validation and integrity checks',
    },
    {
      method: 'POST',
      path: '/interoperability/:dataset/import',
      description: 'Dry-run or execute validated import payload',
    },
  ],
  seedRoutines: ['base-permissions'],
  migrationNotes: [
    'Adapters run against existing PostgreSQL entities. Mongo migration is explicitly out of scope.',
    'Validation performs duplicate detection, required field checks, and cross-reference integrity checks.',
  ],
};
