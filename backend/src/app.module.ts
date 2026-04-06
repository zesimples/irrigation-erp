import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AccessControlModule } from './access-control/access-control.module';
import { ActivitiesModule } from './activities/activities.module';
import { AdminScaffoldModule } from './admin-scaffold/admin-scaffold.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { RbacGuard } from './common/guards/rbac.guard';
import { RequestUserGuard } from './common/guards/request-user.guard';
import { resolveEnvFilePaths, validateEnvironment } from './config/env.validation';
import { CrmModule } from './crm/crm.module';
import { DataInteroperabilityModule } from './data-interoperability/data-interoperability.module';
import { DomainFiltersModule } from './domain-filters/domain-filters.module';
import { FieldServiceModule } from './field-service/field-service.module';
import { HealthController } from './health.controller';
import { InstalledAssetsModule } from './installed-assets/installed-assets.module';
import { InventoryModule } from './inventory/inventory.module';
import { JobsModule } from './jobs/jobs.module';
import { KpiSnapshotsModule } from './kpi-snapshots/kpi-snapshots.module';
import { ObservabilityModule } from './observability/observability.module';
import { RequestContextMiddleware } from './observability/request-context.middleware';
import { PrismaModule } from './prisma/prisma.module';
import { ModuleManifestModule } from './module-manifest/module-manifest.module';
import { PurchasingModule } from './purchasing/purchasing.module';
import { SalesModule } from './sales/sales.module';
import { SecretsModule } from './secrets/secrets.module';
import { StateMachineModule } from './state-machine/state-machine.module';
import { TimelineModule } from './timeline/timeline.module';
import { TelemetryModule } from './telemetry/telemetry.module';
import { UpgradesModule } from './upgrades/upgrades.module';
import { WorkflowsModule } from './workflows/workflows.module';
// New extension modules (A–E)
import { BillingEngineModule } from './billing-engine/billing-engine.module';
import { InterventionsModule } from './interventions/interventions.module';
import { InventoryEnrichmentModule } from './inventory-enrichment/inventory-enrichment.module';
import { LicensingModule } from './licensing/licensing.module';
import { SimLifecycleModule } from './sim-lifecycle/sim-lifecycle.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: resolveEnvFilePaths(process.env.NODE_ENV),
      validate: validateEnvironment,
    }),
    ObservabilityModule,
    SecretsModule,
    PrismaModule,
    CommonModule,
    AccessControlModule,
    ModuleManifestModule,
    StateMachineModule,
    ActivitiesModule,
    TimelineModule,
    DomainFiltersModule,
    AdminScaffoldModule,
    KpiSnapshotsModule,
    JobsModule,
    UpgradesModule,
    AuditModule,
    AuthModule,
    CrmModule,
    SalesModule,
    InventoryModule,
    InstalledAssetsModule,
    FieldServiceModule,
    PurchasingModule,
    TelemetryModule,
    DataInteroperabilityModule,
    WorkflowsModule,
    // Extension modules A–E
    InventoryEnrichmentModule,
    SimLifecycleModule,
    BillingEngineModule,
    InterventionsModule,
    LicensingModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: RequestUserGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RbacGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
