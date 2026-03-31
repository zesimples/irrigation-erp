import { ModuleManifest } from '../module-manifest.types';

export const upgradesManifest: ModuleManifest = {
  key: 'upgrades',
  displayName: 'Upgrade Framework',
  version: '1.0.0',
  owner: 'Platform Team',
  dependencies: ['module-manifest'],
  permissions: ['upgrades.read', 'upgrades.execute'],
  routes: [
    { method: 'GET', path: '/upgrades/registry', description: 'List known upgrades' },
    {
      method: 'GET',
      path: '/upgrades/readiness',
      description: 'Run readiness and preflight checks',
    },
    { method: 'POST', path: '/upgrades/run', description: 'Execute upgrade registration run' },
  ],
  seedRoutines: [],
  migrationNotes: ['Upgrade runs are persisted with preflight and result report payloads.'],
};
