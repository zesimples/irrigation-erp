import {
  buildSampleKey,
  clampPercentage,
  stableJsonStringify,
} from '../../src/telemetry/integration/telemetry-reconciliation.utils';

describe('telemetry-reconciliation.utils', () => {
  it('buildSampleKey is deterministic regardless of metric key order', () => {
    const observedAt = new Date('2026-03-27T10:00:00.000Z');

    const first = buildSampleKey({
      providerKey: 'mock-local',
      externalId: 'probe-1',
      observedAt,
      metrics: {
        moisturePct: 20,
        temperatureC: 18.4,
      },
    });

    const second = buildSampleKey({
      providerKey: 'mock-local',
      externalId: 'probe-1',
      observedAt,
      metrics: {
        temperatureC: 18.4,
        moisturePct: 20,
      },
    });

    expect(first).toEqual(second);
    expect(first).toHaveLength(64);
  });

  it('stableJsonStringify serializes nested objects in stable order', () => {
    const left = stableJsonStringify({ b: 1, a: { d: 2, c: 1 } });
    const right = stableJsonStringify({ a: { c: 1, d: 2 }, b: 1 });

    expect(left).toEqual(right);
  });

  it('clampPercentage keeps values between 0 and 100', () => {
    expect(clampPercentage(110)).toBe(100);
    expect(clampPercentage(-4)).toBe(0);
    expect(clampPercentage(49.8)).toBe(50);
    expect(clampPercentage(undefined)).toBeUndefined();
  });
});
