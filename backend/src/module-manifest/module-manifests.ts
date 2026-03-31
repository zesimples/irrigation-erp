import { ModuleManifest } from './module-manifest.types';
import { activitiesManifest } from './manifests/activities.manifest';
import { adminScaffoldManifest } from './manifests/admin-scaffold.manifest';
import { auditManifest } from './manifests/audit.manifest';
import { authManifest } from './manifests/auth.manifest';
import { commonManifest } from './manifests/common.manifest';
import { crmManifest } from './manifests/crm.manifest';
import { dataInteroperabilityManifest } from './manifests/data-interoperability.manifest';
import { domainFiltersManifest } from './manifests/domain-filters.manifest';
import { equipmentProviderIntegrationManifest } from './manifests/equipment-provider-integration.manifest';
import { fieldServiceManifest } from './manifests/field-service.manifest';
import { installedAssetsManifest } from './manifests/installed-assets.manifest';
import { inventoryManifest } from './manifests/inventory.manifest';
import { jobsManifest } from './manifests/jobs.manifest';
import { kpiSnapshotsManifest } from './manifests/kpi-snapshots.manifest';
import { moduleManifestManifest } from './manifests/module-manifest.manifest';
import { purchasingManifest } from './manifests/purchasing.manifest';
import { salesManifest } from './manifests/sales.manifest';
import { stateMachineManifest } from './manifests/state-machine.manifest';
import { telemetryManifest } from './manifests/telemetry.manifest';
import { timelineManifest } from './manifests/timeline.manifest';
import { upgradesManifest } from './manifests/upgrades.manifest';
import { workflowsManifest } from './manifests/workflows.manifest';

export const MODULE_MANIFESTS: ModuleManifest[] = [
  commonManifest,
  moduleManifestManifest,
  auditManifest,
  authManifest,
  crmManifest,
  salesManifest,
  inventoryManifest,
  fieldServiceManifest,
  installedAssetsManifest,
  purchasingManifest,
  workflowsManifest,
  stateMachineManifest,
  activitiesManifest,
  timelineManifest,
  domainFiltersManifest,
  adminScaffoldManifest,
  dataInteroperabilityManifest,
  equipmentProviderIntegrationManifest,
  kpiSnapshotsManifest,
  telemetryManifest,
  jobsManifest,
  upgradesManifest,
];
