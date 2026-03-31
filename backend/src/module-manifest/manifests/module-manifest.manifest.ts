import { ModuleManifest } from '../module-manifest.types';

export const moduleManifestManifest: ModuleManifest = {
  key: 'module-manifest',
  displayName: 'Module Manifest Contract',
  version: '1.0.0',
  owner: 'Platform Team',
  dependencies: ['common'],
  permissions: ['platform.modules.read'],
  routes: [
    {
      method: 'GET',
      path: '/platform/module-manifests',
      description: 'List module manifests and validation issues',
    },
    {
      method: 'GET',
      path: '/platform/module-manifests/:moduleKey',
      description: 'Get a single module manifest',
    },
  ],
  seedRoutines: [],
  migrationNotes: ['Manifest validation fails fast during module initialization on blocking issues.'],
};
