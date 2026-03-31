import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MetricsService } from '../../observability/metrics.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MappingIssue } from './telemetry-integration.types';

@Injectable()
export class TelemetryQualityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly metricsService: MetricsService,
  ) {}

  async quarantineIssue(
    providerKey: string,
    issue: MappingIssue,
    runId?: string,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    this.metricsService.incrementEquipmentQuarantine(providerKey, issue.reasonCode);

    return tx.equipmentDataQuarantine.create({
      data: {
        runId,
        providerKey,
        streamKind: issue.streamKind,
        dedupeKey: issue.dedupeKey,
        reasonCode: issue.reasonCode,
        reasonMessage: issue.reasonMessage,
        rawPayload: issue.rawPayload as Prisma.InputJsonValue,
        observedAt: issue.observedAt,
      },
    });
  }

  async quarantineIssues(
    providerKey: string,
    issues: MappingIssue[],
    runId?: string,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    if (issues.length === 0) {
      return 0;
    }

    for (const issue of issues) {
      await this.quarantineIssue(providerKey, issue, runId, tx);
    }

    return issues.length;
  }

  async listQuarantine(params: {
    providerKey?: string;
    unresolvedOnly?: boolean;
    limit?: number;
  }) {
    return this.prisma.equipmentDataQuarantine.findMany({
      where: {
        providerKey: params.providerKey,
        resolvedAt: params.unresolvedOnly ? null : undefined,
      },
      orderBy: [{ resolvedAt: 'asc' }, { createdAt: 'desc' }],
      take: params.limit ?? 100,
      include: {
        resolvedBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        run: {
          select: {
            id: true,
            status: true,
            jobKind: true,
          },
        },
      },
    });
  }

  async resolveQuarantine(recordId: string, actorId: string, resolutionNotes?: string) {
    return this.prisma.equipmentDataQuarantine.update({
      where: { id: recordId },
      data: {
        resolvedAt: new Date(),
        resolvedById: actorId,
        resolutionNotes,
      },
      include: {
        resolvedBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });
  }

  async getQualityMetrics(providerKey?: string) {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [unresolvedCount, recentCount, byReason, byProvider, duplicateConflictsLast24h] =
      await Promise.all([
        this.prisma.equipmentDataQuarantine.count({
          where: {
            providerKey,
            resolvedAt: null,
          },
        }),
        this.prisma.equipmentDataQuarantine.count({
          where: {
            providerKey,
            createdAt: { gte: since24h },
          },
        }),
        this.prisma.equipmentDataQuarantine.groupBy({
          by: ['reasonCode'],
          where: {
            providerKey,
            createdAt: { gte: since24h },
          },
          _count: {
            reasonCode: true,
          },
        }),
        this.prisma.equipmentDataQuarantine.groupBy({
          by: ['providerKey'],
          where: {
            ...(providerKey ? { providerKey } : {}),
            createdAt: { gte: since24h },
          },
          _count: {
            providerKey: true,
          },
        }),
        this.prisma.equipmentDataQuarantine.count({
          where: {
            providerKey,
            reasonCode: 'DUPLICATE_SAMPLE_CONFLICT',
            createdAt: { gte: since24h },
          },
        }),
      ]);

    return {
      unresolvedCount,
      recentCount,
      duplicateConflictsLast24h,
      byReason: byReason.map((entry) => ({
        reasonCode: entry.reasonCode,
        count: entry._count.reasonCode,
      })),
      byProvider: byProvider.map((entry) => ({
        providerKey: entry.providerKey,
        count: entry._count.providerKey,
      })),
    };
  }
}
