import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { JobStatus, Prisma } from '@prisma/client';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BillingEngineService } from '../billing-engine/billing-engine.service';
import { KpiSnapshotsService } from '../kpi-snapshots/kpi-snapshots.service';
import { LicensingService } from '../licensing/licensing.service';
import { PrismaService } from '../prisma/prisma.service';

interface JobPayloadMap {
  GENERATE_SALES_ORDER_SUMMARY: {
    salesOrderId: string;
    orderNumber: string;
  };
  REFRESH_KPI_SNAPSHOT: {
    reason: string;
  };
  SETUP_BILLING_SCHEDULE: {
    installedAssetId: string;
    installationDate: string;
  };
  ADVANCE_BILLING_CYCLES: Record<string, never>;
  CHECK_LICENSE_SUSPENSION: Record<string, never>;
}

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private pollingTimer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly workerId = `api-${process.pid}`;

  constructor(
    private readonly prisma: PrismaService,
    private readonly kpiSnapshotsService: KpiSnapshotsService,
    private readonly billingEngineService: BillingEngineService,
    private readonly licensingService: LicensingService,
  ) {}

  onModuleInit() {
    this.pollingTimer = setInterval(() => {
      void this.processNext();
    }, 3000);
  }

  onModuleDestroy() {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
  }

  async enqueue(
    type: keyof JobPayloadMap | string,
    payload: unknown,
    createdById?: string,
    options?: { maxAttempts?: number; availableAt?: Date },
  ) {
    return this.prisma.job.create({
      data: {
        type,
        payload: payload as Prisma.InputJsonValue,
        createdById,
        maxAttempts: options?.maxAttempts ?? 3,
        availableAt: options?.availableAt ?? new Date(),
      },
    });
  }

  async list(limit = 100) {
    return this.prisma.job.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async get(jobId: string) {
    return this.prisma.job.findUnique({ where: { id: jobId } });
  }

  async retry(jobId: string) {
    return this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: JobStatus.QUEUED,
        errorMessage: null,
        availableAt: new Date(),
      },
    });
  }

  private async processNext() {
    if (this.running) {
      return;
    }

    this.running = true;
    try {
      const now = new Date();
      const candidate = await this.prisma.job.findFirst({
        where: {
          status: JobStatus.QUEUED,
          availableAt: {
            lte: now,
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      if (!candidate) {
        return;
      }

      const lockResult = await this.prisma.job.updateMany({
        where: {
          id: candidate.id,
          status: JobStatus.QUEUED,
        },
        data: {
          status: JobStatus.RUNNING,
          lockedAt: now,
          lockedBy: this.workerId,
          attempts: { increment: 1 },
        },
      });

      if (lockResult.count === 0) {
        return;
      }

      const locked = await this.prisma.job.findUniqueOrThrow({
        where: { id: candidate.id },
      });

      try {
        const result = await this.runProcessor(locked.type, locked.payload);

        await this.prisma.job.update({
          where: { id: locked.id },
          data: {
            status: JobStatus.SUCCEEDED,
            result: result as Prisma.InputJsonValue,
            errorMessage: null,
            completedAt: new Date(),
            lockedAt: null,
          },
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown job error';
        const nextAttempt = locked.attempts + 1;
        const shouldRetry = nextAttempt < locked.maxAttempts;

        await this.prisma.job.update({
          where: { id: locked.id },
          data: {
            status: shouldRetry ? JobStatus.QUEUED : JobStatus.FAILED,
            errorMessage,
            availableAt: shouldRetry ? new Date(Date.now() + 30_000) : locked.availableAt,
            lockedAt: null,
          },
        });

        this.logger.error(`Job ${locked.id} (${locked.type}) failed: ${errorMessage}`);
      }
    } finally {
      this.running = false;
    }
  }

  private async runProcessor(type: string, payload: unknown): Promise<Record<string, unknown>> {
    if (type === 'GENERATE_SALES_ORDER_SUMMARY') {
      const input = payload as JobPayloadMap['GENERATE_SALES_ORDER_SUMMARY'];

      const order = await this.prisma.salesOrder.findUnique({
        where: { id: input.salesOrderId },
        include: {
          customer: true,
          items: {
            include: {
              product: true,
            },
          },
        },
      });

      if (!order) {
        throw new Error(`Sales order ${input.salesOrderId} not found`);
      }

      const lines = [
        `Sales Order: ${order.orderNumber}`,
        `Customer: ${order.customer?.legalName ?? order.customerId}`,
        `Status: ${order.status}`,
        `Total Gross: ${order.totalGross.toFixed(2)} ${order.currency}`,
        'Lines:',
        ...order.items.map(
          (item) =>
            ` - ${item.product?.sku ?? item.productId} ${item.product?.name ?? ''} x${item.quantityOrdered} = ${item.lineTotal.toFixed(2)}`,
        ),
      ];

      const outputDir = join(process.cwd(), 'tmp', 'job-output');
      await mkdir(outputDir, { recursive: true });
      const outputPath = join(outputDir, `${order.orderNumber}.txt`);
      await writeFile(outputPath, `${lines.join('\n')}\n`, 'utf8');

      return {
        outputPath,
        orderId: order.id,
        orderNumber: order.orderNumber,
      };
    }

    if (type === 'REFRESH_KPI_SNAPSHOT') {
      const input = payload as JobPayloadMap['REFRESH_KPI_SNAPSHOT'];
      const snapshot = await this.kpiSnapshotsService.refreshGlobal();
      return {
        reason: input.reason,
        snapshotKey: snapshot.snapshotKey,
        updatedAt: snapshot.updatedAt.toISOString(),
      };
    }

    if (type === 'SETUP_BILLING_SCHEDULE') {
      const input = payload as JobPayloadMap['SETUP_BILLING_SCHEDULE'];
      const result = await this.billingEngineService.setupBillingSchedule(
        input.installedAssetId,
        new Date(input.installationDate),
      );
      return result;
    }

    if (type === 'ADVANCE_BILLING_CYCLES') {
      const result = await this.billingEngineService.advanceBillingCycles();
      return result;
    }

    if (type === 'CHECK_LICENSE_SUSPENSION') {
      const result = await this.licensingService.runSuspensionCheck();
      return result;
    }

    throw new Error(`Unknown job type: ${type}`);
  }

  /**
   * Enqueue the daily ADVANCE_BILLING_CYCLES job (idempotent — safe to call from a cron trigger).
   */
  async enqueueDailyBillingAdvance() {
    return this.enqueue('ADVANCE_BILLING_CYCLES', {}, undefined, { maxAttempts: 3 });
  }

  /**
   * Enqueue the daily CHECK_LICENSE_SUSPENSION job (idempotent).
   */
  async enqueueDailyLicenseSuspensionCheck() {
    return this.enqueue('CHECK_LICENSE_SUSPENSION', {}, undefined, { maxAttempts: 3 });
  }
}
