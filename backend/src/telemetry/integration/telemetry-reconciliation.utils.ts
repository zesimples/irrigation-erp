import { createHash } from 'node:crypto';

export function stableJsonStringify(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }

  if (typeof value !== 'object') {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableJsonStringify(entry)).join(',')}]`;
  }

  const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) =>
    left.localeCompare(right),
  );

  return `{${entries
    .map(([key, item]) => `${JSON.stringify(key)}:${stableJsonStringify(item)}`)
    .join(',')}}`;
}

export function buildSampleKey(input: {
  providerKey: string;
  externalId: string;
  observedAt: Date;
  metrics: Record<string, number>;
}): string {
  const normalizedMetrics = stableJsonStringify(input.metrics);
  const raw = `${input.providerKey}|${input.externalId}|${input.observedAt.toISOString()}|${normalizedMetrics}`;

  return createHash('sha256').update(raw).digest('hex');
}

export function clampPercentage(value: number | undefined): number | undefined {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return undefined;
  }

  if (!Number.isFinite(value)) {
    return undefined;
  }

  const rounded = Math.round(value);
  return Math.min(100, Math.max(0, rounded));
}
