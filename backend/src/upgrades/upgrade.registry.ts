import { UpgradeDefinition } from './upgrade.types';

export const UPGRADE_REGISTRY: UpgradeDefinition[] = [
  {
    version: '2026.03.27.01',
    title: 'Module manifest + state machine baseline',
    required: true,
    migrationNotes: [
      'Introduce module manifest registry endpoint.',
      'Enable state transition audit table and guard enforcement.',
    ],
  },
  {
    version: '2026.03.27.02',
    title: 'Activity and timeline rollout',
    required: true,
    migrationNotes: [
      'Create Activity and ChatterEntry models.',
      'Expose timeline feed endpoints for CRM/Sales/Field Service entities.',
    ],
  },
  {
    version: '2026.03.27.03',
    title: 'Domain filters + record rules + jobs/kpi snapshots',
    required: true,
    migrationNotes: [
      'Enable persisted domain filter DSL and record-level access policies.',
      'Deploy async jobs queue and KPI snapshot materialization.',
    ],
  },
];
