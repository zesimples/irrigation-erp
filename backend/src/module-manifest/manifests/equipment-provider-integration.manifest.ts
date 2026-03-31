import { ModuleManifest } from '../module-manifest.types';

export const equipmentProviderIntegrationManifest: ModuleManifest = {
  key: 'equipment-provider-integration',
  displayName: 'Equipment Provider Integration Boundary',
  version: '2.0.0',
  owner: 'Platform Integrations',
  dependencies: ['common', 'telemetry'],
  permissions: ['telemetry.read'],
  routes: [],
  seedRoutines: [],
  migrationNotes: [
    'Introduced contract-first HTTP provider client with auth, pagination, retries, backoff and rate-limit handling.',
    'Added configuration-driven provider selection with mock-local fallback and active provider resolution.',
  ],
};
