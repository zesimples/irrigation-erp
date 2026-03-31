import { ModuleManifest } from '../module-manifest.types';

export const workflowsManifest: ModuleManifest = {
  key: 'workflows',
  displayName: 'Cross-module Workflows',
  version: '1.0.0',
  owner: 'Platform Team',
  dependencies: ['sales', 'inventory', 'field-service', 'installed-assets', 'audit'],
  permissions: ['workflows.core_flow.execute'],
  routes: [
    {
      method: 'POST',
      path: '/workflows/core-flow/client-to-maintenance',
      description: 'Run full client-to-maintenance orchestration',
    },
  ],
  seedRoutines: ['prisma/seed.ts#all'],
  migrationNotes: ['Workflow orchestration assumes stock and technician seed readiness.'],
};
