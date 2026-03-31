import { AuthUser } from '../../common/types/auth-user';

export interface OfficeDatasetMetadata {
  key: string;
  label: string;
  description: string;
  supportsExport: boolean;
  supportsImport: boolean;
  sampleSchema: Record<string, unknown>;
}

export type ValidationSeverity = 'error' | 'warning';

export interface OfficeImportValidationIssue {
  code: string;
  severity: ValidationSeverity;
  row: number;
  field?: string;
  message: string;
}

export interface OfficeImportValidationResult {
  dataset: string;
  valid: boolean;
  stats: {
    rowsReceived: number;
    errorCount: number;
    warningCount: number;
  };
  issues: OfficeImportValidationIssue[];
  normalizedRows: Record<string, unknown>[];
}

export interface OfficeImportResult {
  dataset: string;
  dryRun: boolean;
  processed: number;
  created: number;
  updated: number;
  skipped: number;
  validation: OfficeImportValidationResult;
}

export interface OfficeDataAdapter {
  readonly metadata: OfficeDatasetMetadata;

  exportRows(limit?: number): Promise<Record<string, unknown>[]>;

  validateRows(rows: unknown[], user: AuthUser): Promise<OfficeImportValidationResult>;

  importRows(
    rows: Record<string, unknown>[],
    options: { dryRun: boolean; user: AuthUser },
  ): Promise<Omit<OfficeImportResult, 'dataset' | 'validation'>>;
}
