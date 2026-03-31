import {
  OfficeImportValidationIssue,
  OfficeImportValidationResult,
} from './office-data.adapter';

export function buildValidationResult(
  dataset: string,
  normalizedRows: Record<string, unknown>[],
  issues: OfficeImportValidationIssue[],
): OfficeImportValidationResult {
  const errorCount = issues.filter((issue) => issue.severity === 'error').length;
  const warningCount = issues.filter((issue) => issue.severity === 'warning').length;

  return {
    dataset,
    valid: errorCount === 0,
    stats: {
      rowsReceived: normalizedRows.length,
      errorCount,
      warningCount,
    },
    issues,
    normalizedRows,
  };
}

export function asTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function asBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }

  return undefined;
}

export function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return undefined;
}
