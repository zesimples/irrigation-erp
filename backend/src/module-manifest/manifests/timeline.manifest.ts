import { ModuleManifest } from '../module-manifest.types';

export const timelineManifest: ModuleManifest = {
  key: 'timeline',
  displayName: 'Chatter & Timeline',
  version: '1.0.0',
  owner: 'Operations Excellence',
  dependencies: ['activities', 'audit', 'state-machine'],
  permissions: ['timeline.read', 'timeline.write'],
  routes: [
    {
      method: 'GET',
      path: '/timeline/:entityType/:entityId',
      description: 'Get unified timeline for a record',
    },
    {
      method: 'POST',
      path: '/timeline/:entityType/:entityId/notes',
      description: 'Add timeline note',
    },
  ],
  seedRoutines: [],
  migrationNotes: ['Timeline merges notes, transitions, activities, audit, and asset events.'],
};
