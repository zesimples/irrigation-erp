import { ModuleManifest } from '../module-manifest.types';

export const stateMachineManifest: ModuleManifest = {
  key: 'state-machine',
  displayName: 'State Machine',
  version: '1.0.0',
  owner: 'Platform Team',
  dependencies: ['audit'],
  permissions: ['platform.transitions.read'],
  routes: [
    {
      method: 'GET',
      path: '/state-machine/:entityType/:entityId/transitions',
      description: 'List transition audit trail',
    },
  ],
  seedRoutines: [],
  migrationNotes: ['Enforces allowed transitions for quotation, sales order, work order, purchase order.'],
};
