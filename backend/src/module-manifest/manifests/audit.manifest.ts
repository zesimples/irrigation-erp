import { ModuleManifest } from '../module-manifest.types';

export const auditManifest: ModuleManifest = {
  key: 'audit',
  displayName: 'Audit',
  version: '1.0.0',
  owner: 'Platform Team',
  dependencies: ['common'],
  permissions: [],
  routes: [],
  seedRoutines: [],
  migrationNotes: ['Audit log table should retain lifecycle actions for all transactional modules.'],
};
