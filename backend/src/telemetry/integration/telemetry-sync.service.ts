import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  EquipmentSyncJobKind,
  EquipmentSyncRun,
  EquipmentSyncRunStatus,
  EquipmentSyncTriggerType,
  Prisma,
} from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { EquipmentProviderRegistry } from '../../integrations/equipment-provider/equipment-provider.registry';
import {
  ProviderDeviceMetadataRecord,
  ProviderPaginatedResult,
  ProviderTelemetryStationRecord,
} from '../../integrations/equipment-provider/equipment-provider.types';
import { MetricsService } from '../../observability/metrics.service';
import { AppLoggerService } from '../../observability/app-logger.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  MappingIssue,
  SyncRunStats,
  SyncStats,
} from './telemetry-integration.types';
import { TelemetryCanonicalMapperService } from './telemetry-canonical.mapper.service';
import { TelemetryQualityService } from './telemetry-quality.service';
import { TelemetryReconciliationService } from './telemetry-reconciliation.service';

interface TriggerSyncInput {
  providerKey?: string;
  jobKind?: EquipmentSyncJobKind;
  triggerType?: EquipmentSyncTriggerType;
  requestedById?: string;
  maxAttempts?: number;
}

@Injectable()
export class TelemetrySyncService implements OnModuleInit, OnModuleDestroy {
  private readonly syncEnabled: boolean;
  private readonly syncIntervalSeconds: number;
  private readonly maxPageSize: number;
  private readonly maxPagesPerRun: number;
  private readonly retryBackoffMs: number;
  private readonly defaultMaxAttempts: number;
  private scheduleTimer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: EquipmentProviderRegistry,
    private readonly mapper: TelemetryCanonicalMapperService,
    private readonly reconciliation: TelemetryReconciliationService,
    private readonly qualityService: TelemetryQualityService,
    private readonly metricsService: MetricsService,
    private readonly logger: AppLoggerService,
    configService: ConfigService,
  ) {
    const nodeEnv = configService.get<string>('NODE_ENV', 'development');
    this.syncEnabled = configService.get<boolean>(
      'EQUIPMENT_PROVIDER_SYNC_ENABLED',
      nodeEnv !== 'test',
    );
    this.syncIntervalSeconds = configService.get<number>('EQUIPMENT_PROVIDER_SYNC_INTERVAL_SECONDS', 300);
    this.maxPageSize = configService.get<number>('EQUIPMENT_PROVIDER_MAX_PAGE_SIZE', 200);
    this.maxPagesPerRun = configService.get<number>('EQUIPMENT_PROVIDER_MAX_PAGES_PER_RUN', 25);
    this.retryBackoffMs = configService.get<number>('EQUIPMENT_PROVIDER_SYNC_RETRY_BACKOFF_MS', 30_000);
    this.defaultMaxAttempts = configService.get<number>('EQUIPMENT_PROVIDER_SYNC_MAX_ATTEMPTS', 3);
  }

  onModuleInit() {
    if (!this.syncEnabled) {
      return;
    }

    this.scheduleTimer = setInterval(() => {
      void this.runScheduledTick();
    }, this.syncIntervalSeconds * 1000);
  }

  onModuleDestroy() {
    if (this.scheduleTimer) {
      clearInterval(this.scheduleTimer);
      this.scheduleTimer = null;
    }
  }

  async listRuns(limit = 50, status?: EquipmentSyncRunStatus) {
    return this.prisma.equipmentSyncRun.findMany({
      where: status ? { status } : undefined,
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
  }

  async getRun(runId: string) {
    return this.prisma.equipmentSyncRun.findUnique({ where: { id: runId } });
  }

  async triggerSync(input: TriggerSyncInput = {}) {
    const providerKey = input.providerKey ?? this.registry.getActiveProviderKey();
    const jobKind = input.jobKind ?? EquipmentSyncJobKind.FULL;
    const triggerType = input.triggerType ?? EquipmentSyncTriggerType.ON_DEMAND;

    const alreadyRunning = await this.prisma.equipmentSyncRun.findFirst({
      where: {
        providerKey,
        status: {
          in: [EquipmentSyncRunStatus.RUNNING, EquipmentSyncRunStatus.RETRYING],
        },
      },
      orderBy: {
        startedAt: 'desc',
      },
    });

    if (alreadyRunning) {
      return alreadyRunning;
    }

    const createdRun = await this.prisma.equipmentSyncRun.create({
      data: {
        providerKey,
        jobKind,
        triggerType,
        status: EquipmentSyncRunStatus.RUNNING,
        requestedById: input.requestedById,
        maxAttempts: input.maxAttempts ?? this.defaultMaxAttempts,
        retryBackoffMs: this.retryBackoffMs,
      },
    });

    return this.executeRun(createdRun.id);
  }

  async getStatus() {
    const providerEntries = this.registry.list();

    const providerHealth = await Promise.all(
      providerEntries.map(async (providerEntry) => {
        try {
          const provider = this.registry.get(providerEntry.key);
          const health = await provider.healthCheck();
          return {
            ...providerEntry,
            health,
          };
        } catch (error) {
          return {
            ...providerEntry,
            health: {
              ok: false,
              checkedAt: new Date().toISOString(),
              latencyMs: 0,
              detail: error instanceof Error ? error.message : 'Failed to check health',
            },
          };
        }
      }),
    );

    const [latestRuns, checkpoints, quality] = await Promise.all([
      this.prisma.equipmentSyncRun.findMany({
        orderBy: { startedAt: 'desc' },
        take: 15,
      }),
      this.prisma.equipmentSyncCheckpoint.findMany({
        where: {
          providerKey: this.registry.getActiveProviderKey(),
        },
        orderBy: {
          streamKind: 'asc',
        },
      }),
      this.qualityService.getQualityMetrics(this.registry.getActiveProviderKey()),
    ]);

    return {
      activeProviderKey: this.registry.getActiveProviderKey(),
      syncEnabled: this.syncEnabled,
      syncIntervalSeconds: this.syncIntervalSeconds,
      maxPageSize: this.maxPageSize,
      maxPagesPerRun: this.maxPagesPerRun,
      retryBackoffMs: this.retryBackoffMs,
      providers: providerHealth,
      latestRuns,
      checkpoints,
      quality,
    };
  }

  private async runScheduledTick() {
    if (this.running) {
      return;
    }

    this.running = true;
    try {
      await this.triggerSync({
        triggerType: EquipmentSyncTriggerType.SCHEDULED,
        jobKind: EquipmentSyncJobKind.FULL,
      });
    } catch (error) {
      this.logger.logWithMeta(
        'error',
        'Scheduled telemetry sync failed',
        {
          error: error instanceof Error ? error.message : 'unknown',
        },
        TelemetrySyncService.name,
      );
    } finally {
      this.running = false;
    }
  }

  private async executeRun(runId: string) {
    const run = await this.prisma.equipmentSyncRun.findUniqueOrThrow({ where: { id: runId } });

    let attempt = run.attempt;
    while (attempt <= run.maxAttempts) {
      try {
        if (attempt > 1) {
          await this.prisma.equipmentSyncRun.update({
            where: { id: run.id },
            data: {
              status: EquipmentSyncRunStatus.RETRYING,
              attempt,
              nextRetryAt: new Date(Date.now() + run.retryBackoffMs),
            },
          });

          await this.wait(run.retryBackoffMs);
        }

        const stats = await this.performSync(run.providerKey, run.jobKind, run.id);
        const hasQuarantine = stats.totals.quarantined > 0;

        const completed = await this.prisma.equipmentSyncRun.update({
          where: { id: run.id },
          data: {
            status: hasQuarantine ? EquipmentSyncRunStatus.PARTIAL : EquipmentSyncRunStatus.SUCCEEDED,
            attempt,
            nextRetryAt: null,
            finishedAt: new Date(),
            stats: stats as unknown as Prisma.InputJsonValue,
          },
        });

        this.metricsService.incrementEquipmentSyncRun(
          run.providerKey,
          run.jobKind,
          completed.status,
        );

        return completed;
      } catch (error) {
        const normalizedError = error instanceof Error ? error : new Error('Unknown sync run error');
        const retryable = attempt < run.maxAttempts;

        await this.prisma.equipmentSyncRun.update({
          where: { id: run.id },
          data: {
            status: retryable ? EquipmentSyncRunStatus.RETRYING : EquipmentSyncRunStatus.FAILED,
            attempt,
            nextRetryAt: retryable ? new Date(Date.now() + run.retryBackoffMs) : null,
            finishedAt: retryable ? null : new Date(),
            errorTrace: {
              message: normalizedError.message,
              stack: normalizedError.stack,
              failedAt: new Date().toISOString(),
              attempt,
            } as Prisma.InputJsonValue,
          },
        });

        if (!retryable) {
          this.metricsService.incrementEquipmentSyncRun(
            run.providerKey,
            run.jobKind,
            EquipmentSyncRunStatus.FAILED,
          );
          throw normalizedError;
        }
      }

      attempt += 1;
    }

    return this.prisma.equipmentSyncRun.findUniqueOrThrow({ where: { id: run.id } });
  }

  private async performSync(
    providerKey: string,
    jobKind: EquipmentSyncJobKind,
    runId: string,
  ): Promise<SyncRunStats> {
    const streams = this.resolveStreams(jobKind);
    const stats = this.createEmptyRunStats();

    if (streams.includes(EquipmentSyncJobKind.DEVICES)) {
      stats.devices = await this.syncStationStream(providerKey, EquipmentSyncJobKind.DEVICES, runId);
    }

    if (streams.includes(EquipmentSyncJobKind.TELEMETRY)) {
      stats.telemetry = await this.syncStationStream(providerKey, EquipmentSyncJobKind.TELEMETRY, runId);
    }

    if (streams.includes(EquipmentSyncJobKind.METADATA)) {
      stats.metadata = await this.syncMetadataStream(providerKey, runId);
    }

    stats.totals = {
      pagesFetched: stats.devices.pagesFetched + stats.telemetry.pagesFetched + stats.metadata.pagesFetched,
      recordsReceived:
        stats.devices.recordsReceived + stats.telemetry.recordsReceived + stats.metadata.recordsReceived,
      recordsMapped:
        stats.devices.recordsMapped + stats.telemetry.recordsMapped + stats.metadata.recordsMapped,
      devicesCreated:
        stats.devices.devicesCreated + stats.telemetry.devicesCreated + stats.metadata.devicesCreated,
      devicesUpdated:
        stats.devices.devicesUpdated + stats.telemetry.devicesUpdated + stats.metadata.devicesUpdated,
      samplesInserted:
        stats.devices.samplesInserted + stats.telemetry.samplesInserted + stats.metadata.samplesInserted,
      samplesDeduplicated:
        stats.devices.samplesDeduplicated +
        stats.telemetry.samplesDeduplicated +
        stats.metadata.samplesDeduplicated,
      metadataUpdated:
        stats.devices.metadataUpdated + stats.telemetry.metadataUpdated + stats.metadata.metadataUpdated,
      quarantined: stats.devices.quarantined + stats.telemetry.quarantined + stats.metadata.quarantined,
    };

    return stats;
  }

  private async syncStationStream(
    providerKey: string,
    streamKind: 'DEVICES' | 'TELEMETRY',
    runId: string,
  ): Promise<SyncStats> {
    const provider = this.registry.get(providerKey);
    const checkpoint = await this.prisma.equipmentSyncCheckpoint.findUnique({
      where: {
        providerKey_streamKind: {
          providerKey,
          streamKind,
        },
      },
    });

    let cursor = checkpoint?.cursor ?? undefined;
    let nextCursor = cursor;

    const streamStats = this.createEmptyStreamStats(streamKind);

    for (let pageIndex = 0; pageIndex < this.maxPagesPerRun; pageIndex += 1) {
      const page =
        streamKind === EquipmentSyncJobKind.DEVICES
          ? await provider.pullDeviceInventoryPage({
              cursor,
              limit: this.maxPageSize,
              since: checkpoint?.lastSyncedAt?.toISOString(),
            })
          : await provider.pullStationTelemetryPage({
              cursor,
              limit: this.maxPageSize,
              since: checkpoint?.lastSyncedAt?.toISOString(),
            });

      nextCursor = page.meta.nextCursor;
      streamStats.pagesFetched += 1;
      streamStats.recordsReceived += page.records.length;

      this.metricsService.observeEquipmentProviderThroughput(providerKey, streamKind, page.records.length);

      await this.processStationPage(providerKey, streamKind, page, runId, streamStats);

      if (!nextCursor) {
        break;
      }

      cursor = nextCursor;
    }

    await this.prisma.equipmentSyncCheckpoint.upsert({
      where: {
        providerKey_streamKind: {
          providerKey,
          streamKind,
        },
      },
      create: {
        providerKey,
        streamKind,
        cursor: nextCursor,
        lastSyncedAt: new Date(),
      },
      update: {
        cursor: nextCursor,
        lastSyncedAt: new Date(),
      },
    });

    return streamStats;
  }

  private async processStationPage(
    providerKey: string,
    streamKind: EquipmentSyncJobKind,
    page: ProviderPaginatedResult<ProviderTelemetryStationRecord>,
    runId: string,
    streamStats: SyncStats,
  ) {
    for (const record of page.records) {
      const mapping = this.mapper.mapStationRecord(providerKey, streamKind, record);

      if (mapping.bundle) {
        streamStats.recordsMapped += 1;
      }

      await this.prisma.$transaction(async (tx) => {
        if (mapping.bundle) {
          const reconciled = await this.reconciliation.reconcileStationBundle(
            streamKind,
            mapping.bundle,
            runId,
            tx,
          );

          streamStats.devicesCreated += reconciled.devicesCreated;
          streamStats.devicesUpdated += reconciled.devicesUpdated;
          streamStats.samplesInserted += reconciled.samplesInserted;
          streamStats.samplesDeduplicated += reconciled.samplesDeduplicated;

          const conflictCount = await this.qualityService.quarantineIssues(
            providerKey,
            reconciled.conflicts,
            runId,
            tx,
          );
          streamStats.quarantined += conflictCount;
        }

        const issueCount = await this.qualityService.quarantineIssues(
          providerKey,
          mapping.issues,
          runId,
          tx,
        );

        streamStats.quarantined += issueCount;
      });
    }
  }

  private async syncMetadataStream(providerKey: string, runId: string): Promise<SyncStats> {
    const provider = this.registry.get(providerKey);
    const streamKind = EquipmentSyncJobKind.METADATA;

    const checkpoint = await this.prisma.equipmentSyncCheckpoint.findUnique({
      where: {
        providerKey_streamKind: {
          providerKey,
          streamKind,
        },
      },
    });

    let cursor = checkpoint?.cursor ?? undefined;
    let nextCursor = cursor;
    const streamStats = this.createEmptyStreamStats(streamKind);

    for (let pageIndex = 0; pageIndex < this.maxPagesPerRun; pageIndex += 1) {
      const page = await provider.pullMetadataPage({
        cursor,
        limit: this.maxPageSize,
        since: checkpoint?.lastSyncedAt?.toISOString(),
      });

      nextCursor = page.meta.nextCursor;
      streamStats.pagesFetched += 1;
      streamStats.recordsReceived += page.records.length;
      this.metricsService.observeEquipmentProviderThroughput(providerKey, streamKind, page.records.length);

      const issues: MappingIssue[] = [];
      const validRecords: ProviderDeviceMetadataRecord[] = [];

      for (const record of page.records) {
        if (!record.stationExternalId || record.stationExternalId.trim().length === 0) {
          issues.push({
            streamKind,
            reasonCode: 'INVALID_METADATA_RECORD',
            reasonMessage: 'Metadata record is missing stationExternalId',
            rawPayload: record as unknown as Record<string, unknown>,
          });
          continue;
        }

        validRecords.push(record);
      }

      streamStats.recordsMapped += validRecords.length;

      await this.prisma.$transaction(async (tx) => {
        const metadataUpdated = await this.reconciliation.applyMetadataBatch(providerKey, validRecords, tx);
        streamStats.metadataUpdated += metadataUpdated;

        const quarantineCount = await this.qualityService.quarantineIssues(
          providerKey,
          issues,
          runId,
          tx,
        );
        streamStats.quarantined += quarantineCount;
      });

      if (!nextCursor) {
        break;
      }

      cursor = nextCursor;
    }

    await this.prisma.equipmentSyncCheckpoint.upsert({
      where: {
        providerKey_streamKind: {
          providerKey,
          streamKind,
        },
      },
      create: {
        providerKey,
        streamKind,
        cursor: nextCursor,
        lastSyncedAt: new Date(),
      },
      update: {
        cursor: nextCursor,
        lastSyncedAt: new Date(),
      },
    });

    return streamStats;
  }

  private resolveStreams(jobKind: EquipmentSyncJobKind): EquipmentSyncJobKind[] {
    if (jobKind === EquipmentSyncJobKind.FULL) {
      return [
        EquipmentSyncJobKind.DEVICES,
        EquipmentSyncJobKind.TELEMETRY,
        EquipmentSyncJobKind.METADATA,
      ];
    }

    return [jobKind];
  }

  private createEmptyRunStats(): SyncRunStats {
    return {
      devices: this.createEmptyStreamStats(EquipmentSyncJobKind.DEVICES),
      telemetry: this.createEmptyStreamStats(EquipmentSyncJobKind.TELEMETRY),
      metadata: this.createEmptyStreamStats(EquipmentSyncJobKind.METADATA),
      totals: {
        pagesFetched: 0,
        recordsReceived: 0,
        recordsMapped: 0,
        devicesCreated: 0,
        devicesUpdated: 0,
        samplesInserted: 0,
        samplesDeduplicated: 0,
        metadataUpdated: 0,
        quarantined: 0,
      },
    };
  }

  private createEmptyStreamStats(streamKind: EquipmentSyncJobKind): SyncStats {
    return {
      streamKind,
      pagesFetched: 0,
      recordsReceived: 0,
      recordsMapped: 0,
      devicesCreated: 0,
      devicesUpdated: 0,
      samplesInserted: 0,
      samplesDeduplicated: 0,
      metadataUpdated: 0,
      quarantined: 0,
    };
  }

  private async wait(ms: number) {
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  }
}
