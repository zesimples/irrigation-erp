export interface UpgradePreflightCheckResult {
  name: string;
  ok: boolean;
  details?: Record<string, unknown>;
}

export interface UpgradeDefinition {
  version: string;
  title: string;
  migrationNotes: string[];
  required: boolean;
}
