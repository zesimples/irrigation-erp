export type AdminScaffoldEntityKey = 'suppliers' | 'quote-bundle-templates' | 'domain-filters';

export interface AdminScaffoldEntityDefinition {
  key: AdminScaffoldEntityKey;
  label: string;
  description: string;
  lowRisk: true;
  readPermission: string;
  writePermission: string;
  statusField?: string;
  searchableFields: string[];
}

export interface AdminScaffoldListResult {
  entity: AdminScaffoldEntityDefinition;
  page: number;
  pageSize: number;
  total: number;
  items: unknown[];
}
