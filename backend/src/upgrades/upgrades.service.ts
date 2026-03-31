import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UpgradeRunStatus } from '@prisma/client';
import { ModuleManifestRegistry } from '../module-manifest/module-manifest.registry';
import { PrismaService } from '../prisma/prisma.service';
import { UPGRADE_REGISTRY } from './upgrade.registry';
import { UpgradeDefinition, UpgradePreflightCheckResult } from './upgrade.types';

@Injectable()
export class UpgradesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly moduleManifestRegistry: ModuleManifestRegistry,
  ) {}

  listRegistry(): UpgradeDefinition[] {
    return UPGRADE_REGISTRY;
  }

  async getReadiness() {
    const checks = await this.runPreflightChecks();
    const runs = await this.prisma.upgradeRun.findMany({
      orderBy: { startedAt: 'desc' },
    });

    const successful = new Set(
      runs.filter((run) => run.status === UpgradeRunStatus.SUCCEEDED).map((run) => run.version),
    );

    const pending = UPGRADE_REGISTRY.filter((upgrade) => !successful.has(upgrade.version));

    return {
      generatedAt: new Date().toISOString(),
      checks,
      pending,
      applied: runs,
      ready: checks.every((check) => check.ok),
    };
  }

  async runUpgrade(version: string, actorId?: string) {
    const definition = UPGRADE_REGISTRY.find((item) => item.version === version);
    if (!definition) {
      throw new NotFoundException(`Upgrade version ${version} not found in registry`);
    }

    const checks = await this.runPreflightChecks();
    const allOk = checks.every((check) => check.ok);

    const run = await this.prisma.upgradeRun.upsert({
      where: { version },
      create: {
        version,
        summary: definition.title,
        migrationNotes: definition.migrationNotes as Prisma.InputJsonValue,
        status: allOk ? UpgradeRunStatus.SUCCEEDED : UpgradeRunStatus.FAILED,
        actorId,
        preflightReport: checks as unknown as Prisma.InputJsonValue,
        resultReport: {
          executedAt: new Date().toISOString(),
          status: allOk ? 'APPLIED' : 'BLOCKED',
        } as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
      update: {
        summary: definition.title,
        migrationNotes: definition.migrationNotes as Prisma.InputJsonValue,
        status: allOk ? UpgradeRunStatus.SUCCEEDED : UpgradeRunStatus.FAILED,
        actorId,
        preflightReport: checks as unknown as Prisma.InputJsonValue,
        resultReport: {
          executedAt: new Date().toISOString(),
          status: allOk ? 'REAPPLIED' : 'BLOCKED',
        } as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });

    return {
      upgrade: definition,
      run,
      checks,
    };
  }

  private async runPreflightChecks(): Promise<UpgradePreflightCheckResult[]> {
    const [manifestIssues, usersCount, productsCount, warehousesCount] = await Promise.all([
      Promise.resolve(this.moduleManifestRegistry.getValidationIssues()),
      this.prisma.user.count(),
      this.prisma.product.count(),
      this.prisma.warehouse.count(),
    ]);

    return [
      {
        name: 'module_manifest_validation',
        ok: !manifestIssues.some((issue) => issue.severity === 'error'),
        details: { issueCount: manifestIssues.length },
      },
      {
        name: 'seed_users_present',
        ok: usersCount > 0,
        details: { usersCount },
      },
      {
        name: 'seed_products_present',
        ok: productsCount > 0,
        details: { productsCount },
      },
      {
        name: 'seed_warehouses_present',
        ok: warehousesCount > 0,
        details: { warehousesCount },
      },
    ];
  }
}
