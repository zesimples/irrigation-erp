import { ModuleManifest } from '../module-manifest.types';

export const activitiesManifest: ModuleManifest = {
  key: 'activities',
  displayName: 'Activity Engine',
  version: '1.0.0',
  owner: 'Operations Excellence',
  dependencies: ['audit', 'common'],
  permissions: ['activities.read', 'activities.write'],
  routes: [
    { method: 'GET', path: '/activities', description: 'List activities' },
    { method: 'POST', path: '/activities', description: 'Create activity' },
    {
      method: 'POST',
      path: '/activities/:activityId/complete',
      description: 'Complete activity',
    },
    {
      method: 'POST',
      path: '/activities/:activityId/follow-up',
      description: 'Create follow-up activity',
    },
  ],
  seedRoutines: ['prisma/factories/uat-scenario.factory.ts#seedUatScenario'],
  migrationNotes: ['Activity records are linked by entityType/entityId polymorphic keys.'],
};
