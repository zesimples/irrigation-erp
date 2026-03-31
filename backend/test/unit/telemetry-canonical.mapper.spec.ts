import { EquipmentSyncJobKind } from '@prisma/client';
import { TelemetryCanonicalMapperService } from '../../src/telemetry/integration/telemetry-canonical.mapper.service';

describe('TelemetryCanonicalMapperService', () => {
  function createService(maxClockSkewSeconds = 300) {
    const configService = {
      get: jest.fn().mockImplementation((key: string, defaultValue: unknown) => {
        if (key === 'EQUIPMENT_PROVIDER_MAX_CLOCK_SKEW_SECONDS') {
          return maxClockSkewSeconds;
        }

        return defaultValue;
      }),
    };

    return new TelemetryCanonicalMapperService(configService as never);
  }

  it('maps valid station/probe payload to canonical bundle', () => {
    const service = createService();

    const result = service.mapStationRecord(
      'mock-local',
      EquipmentSyncJobKind.TELEMETRY,
      {
        externalId: 'station-1',
        name: 'Station 1',
        observedAt: '2026-03-27T10:00:00.000Z',
        metrics: { flowM3h: 10.5 },
        probes: [
          {
            externalId: 'probe-1',
            name: 'Probe 1',
            observedAt: '2026-03-27T10:00:00.000Z',
            metrics: { moisturePct: 19.2 },
          },
        ],
      },
      new Date('2026-03-27T10:01:00.000Z'),
    );

    expect(result.bundle).toBeDefined();
    expect(result.bundle?.probes).toHaveLength(1);
    expect(result.issues).toHaveLength(0);
  });

  it('quarantines record when timestamp exceeds allowed clock skew', () => {
    const service = createService(120);

    const result = service.mapStationRecord(
      'mock-local',
      EquipmentSyncJobKind.TELEMETRY,
      {
        externalId: 'station-1',
        name: 'Station 1',
        observedAt: '2026-03-27T10:05:00.000Z',
        metrics: {},
        probes: [],
      },
      new Date('2026-03-27T10:00:00.000Z'),
    );

    expect(result.bundle).toBeUndefined();
    expect(result.issues.some((issue) => issue.reasonCode === 'CLOCK_SKEW_EXCEEDED')).toBe(true);
  });

  it('clamps moderate positive clock skew and keeps record ingestible', () => {
    const service = createService(300);

    const result = service.mapStationRecord(
      'mock-local',
      EquipmentSyncJobKind.TELEMETRY,
      {
        externalId: 'station-1',
        name: 'Station 1',
        observedAt: '2026-03-27T10:04:00.000Z',
        metrics: {},
        probes: [],
      },
      new Date('2026-03-27T10:00:00.000Z'),
    );

    expect(result.bundle).toBeDefined();
    expect(result.issues.some((issue) => issue.reasonCode === 'CLOCK_SKEW_CLAMPED')).toBe(true);
  });
});
