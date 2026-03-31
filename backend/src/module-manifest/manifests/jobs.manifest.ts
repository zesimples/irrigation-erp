import { ModuleManifest } from '../module-manifest.types';

export const jobsManifest: ModuleManifest = {
  key: 'jobs',
  displayName: 'Asynchronous Job Queue',
  version: '1.0.0',
  owner: 'Platform Team',
  dependencies: ['kpi-snapshots'],
  permissions: ['jobs.read', 'jobs.write'],
  routes: [
    { method: 'GET', path: '/jobs', description: 'List jobs' },
    { method: 'POST', path: '/jobs', description: 'Enqueue job' },
    { method: 'POST', path: '/jobs/:jobId/retry', description: 'Retry job' },
  ],
  seedRoutines: [],
  migrationNotes: ['Jobs are persisted in DB and processed by in-process worker poller.'],
};
