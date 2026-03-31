import { ModuleManifest } from '../module-manifest.types';

export const commonManifest: ModuleManifest = {
  key: 'common',
  displayName: 'Common Platform Services',
  version: '1.0.0',
  owner: 'Platform Team',
  dependencies: [],
  permissions: [],
  routes: [],
  seedRoutines: [],
  migrationNotes: ['Document sequence and idempotency models are required by dependent modules.'],
};
