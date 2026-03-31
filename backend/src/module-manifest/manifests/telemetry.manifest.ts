import { ModuleManifest } from '../module-manifest.types';

export const telemetryManifest: ModuleManifest = {
  key: 'telemetry',
  displayName: 'Telemetry & Alert Automation',
  version: '2.0.0',
  owner: 'Irrigation Reliability Team',
  dependencies: ['field-service', 'installed-assets', 'kpi-snapshots', 'audit', 'common'],
  permissions: ['telemetry.read', 'telemetry.write'],
  routes: [
    { method: 'GET', path: '/telemetry/providers', description: 'List registered provider adapters' },
    {
      method: 'POST',
      path: '/telemetry/ingest',
      description: 'Run on-demand provider sync using active orchestration pipeline',
    },
    {
      method: 'GET',
      path: '/telemetry/integration/status',
      description: 'Get integration health, provider status, checkpoints and latest sync runs',
    },
    {
      method: 'POST',
      path: '/telemetry/integration/sync',
      description: 'Trigger manual sync run (devices/telemetry/metadata/full)',
    },
    {
      method: 'GET',
      path: '/telemetry/integration/runs',
      description: 'List persisted integration sync runs with retry + stats',
    },
    {
      method: 'GET',
      path: '/telemetry/integration/quarantine',
      description: 'Review quarantined malformed/conflicting records',
    },
    {
      method: 'POST',
      path: '/telemetry/integration/quarantine/:recordId/resolve',
      description: 'Resolve quarantined record after manual review',
    },
    {
      method: 'GET',
      path: '/telemetry/integration/quality',
      description: 'Data quality metrics for integration pipeline',
    },
    { method: 'GET', path: '/telemetry/devices/health', description: 'List normalized device health' },
    { method: 'GET', path: '/telemetry/alerts/rules', description: 'List telemetry alert rules' },
    { method: 'POST', path: '/telemetry/alerts/rules', description: 'Upsert telemetry alert rule' },
    { method: 'GET', path: '/telemetry/alerts/events', description: 'List telemetry alert events' },
    { method: 'POST', path: '/telemetry/alerts/evaluate', description: 'Evaluate rules and auto-create work orders' },
    { method: 'POST', path: '/telemetry/retention/policies', description: 'Upsert telemetry retention policy' },
    { method: 'POST', path: '/telemetry/retention/apply', description: 'Apply telemetry retention policy' },
  ],
  seedRoutines: ['prisma/seed.ts#seedTelemetryDefaults'],
  migrationNotes: [
    'Provider integration upgraded with production-ready sync orchestration and paginated adapter contract.',
    'Added canonical mapping + reconciliation with idempotent upserts, dedupe keys and clock-skew handling.',
    'Added quarantine + quality review APIs and persisted sync run telemetry for operations.',
  ],
};
