import { EquipmentSyncJobKind, TelemetryDeviceType } from '@prisma/client';

export interface CanonicalTelemetrySample {
  observedAt: Date;
  batteryPct?: number;
  signalPct?: number;
  metrics: Record<string, number>;
  rawPayload?: Record<string, unknown>;
  dedupeKey: string;
  sourceDedupeKey: string;
  clockSkewSeconds: number;
}

export interface CanonicalTelemetryDevice {
  providerKey: string;
  externalId: string;
  name?: string;
  deviceType: TelemetryDeviceType;
  equipmentType?: string;
  model?: string;
  customerCode?: string;
  siteCode?: string;
  metadata?: Record<string, unknown>;
  parentExternalId?: string;
  sample: CanonicalTelemetrySample;
}

export interface CanonicalStationBundle {
  station: CanonicalTelemetryDevice;
  probes: CanonicalTelemetryDevice[];
}

export interface MappingIssue {
  streamKind: EquipmentSyncJobKind;
  reasonCode: string;
  reasonMessage: string;
  dedupeKey?: string;
  observedAt?: Date;
  rawPayload: Record<string, unknown>;
}

export interface MappingResult {
  bundle?: CanonicalStationBundle;
  issues: MappingIssue[];
}

export interface SyncStats {
  streamKind: EquipmentSyncJobKind;
  pagesFetched: number;
  recordsReceived: number;
  recordsMapped: number;
  devicesCreated: number;
  devicesUpdated: number;
  samplesInserted: number;
  samplesDeduplicated: number;
  metadataUpdated: number;
  quarantined: number;
}

export interface ReconcileStats {
  devicesCreated: number;
  devicesUpdated: number;
  samplesInserted: number;
  samplesDeduplicated: number;
  conflicts: MappingIssue[];
}

export interface SyncRunStats {
  devices: SyncStats;
  telemetry: SyncStats;
  metadata: SyncStats;
  totals: {
    pagesFetched: number;
    recordsReceived: number;
    recordsMapped: number;
    devicesCreated: number;
    devicesUpdated: number;
    samplesInserted: number;
    samplesDeduplicated: number;
    metadataUpdated: number;
    quarantined: number;
  };
}
