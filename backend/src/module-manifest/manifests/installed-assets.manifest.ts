import { ModuleManifest } from '../module-manifest.types';

export const installedAssetsManifest: ModuleManifest = {
  key: 'installed-assets',
  displayName: 'Installed Assets',
  version: '1.0.0',
  owner: 'After Sales Team',
  dependencies: ['inventory', 'field-service', 'audit', 'common'],
  permissions: ['installed_assets.read', 'installed_assets.write'],
  routes: [
    { method: 'GET', path: '/installed-assets', description: 'List installed assets' },
    { method: 'GET', path: '/installed-assets/:assetId', description: 'Get installed asset' },
    {
      method: 'PATCH',
      path: '/installed-assets/:assetId/digital-twin',
      description: 'Update irrigation digital twin fields',
    },
    {
      method: 'POST',
      path: '/installed-assets/:assetId/calibrations',
      description: 'Add calibration history entry for installed asset',
    },
    {
      method: 'POST',
      path: '/installed-assets/work-orders/:workOrderId/complete-installation',
      description: 'Complete installation from work order',
    },
  ],
  seedRoutines: [],
  migrationNotes: [
    'Asset history events are generated for installation and maintenance lifecycle events.',
    'Irrigation digital twin fields include firmware, depth, zone, crop/soil context and calibration history.',
  ],
};
