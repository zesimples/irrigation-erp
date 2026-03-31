export interface ModuleManifestRoute {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  description: string;
}

export interface ModuleManifest {
  key: string;
  displayName: string;
  version: string;
  dependencies: string[];
  permissions: string[];
  routes: ModuleManifestRoute[];
  seedRoutines: string[];
  migrationNotes: string[];
  owner: string;
}

export interface ModuleManifestValidationIssue {
  severity: 'error' | 'warning';
  message: string;
  moduleKey?: string;
}
