import { ModuleManifest } from '../module-manifest.types';

export const kpiSnapshotsManifest: ModuleManifest = {
  key: 'kpi-snapshots',
  displayName: 'KPI Snapshots',
  version: '1.0.0',
  owner: 'Operations Analytics',
  dependencies: ['field-service', 'inventory', 'purchasing', 'activities'],
  permissions: ['dashboard.read', 'dashboard.refresh'],
  routes: [
    {
      method: 'GET',
      path: '/dashboard/kpi-snapshot',
      description: 'Get stored KPI snapshot',
    },
    {
      method: 'POST',
      path: '/dashboard/kpi-snapshot/refresh',
      description: 'Refresh KPI snapshot',
    },
    {
      method: 'GET',
      path: '/dashboard/irrigation-kpi-snapshot',
      description: 'Get irrigation materialized KPI snapshot',
    },
    {
      method: 'POST',
      path: '/dashboard/irrigation-kpi-snapshot/refresh',
      description: 'Refresh irrigation materialized KPI snapshot',
    },
  ],
  seedRoutines: [],
  migrationNotes: [
    'Snapshot stores open work orders, low-stock alerts, pending PO and open activities.',
    'Irrigation materialized snapshot stores telemetry freshness, MTTR and repeat failure aggregates.',
  ],
};
