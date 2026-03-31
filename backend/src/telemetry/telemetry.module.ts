import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { EquipmentProviderModule } from '../integrations/equipment-provider/equipment-provider.module';
import { KpiSnapshotsModule } from '../kpi-snapshots/kpi-snapshots.module';
import { TelemetryController } from './telemetry.controller';
import { TelemetryService } from './telemetry.service';
import { TelemetryCanonicalMapperService } from './integration/telemetry-canonical.mapper.service';
import { TelemetryQualityService } from './integration/telemetry-quality.service';
import { TelemetryReconciliationService } from './integration/telemetry-reconciliation.service';
import { TelemetrySyncService } from './integration/telemetry-sync.service';

@Module({
  imports: [AuditModule, EquipmentProviderModule, KpiSnapshotsModule],
  providers: [
    TelemetryService,
    TelemetryCanonicalMapperService,
    TelemetryReconciliationService,
    TelemetryQualityService,
    TelemetrySyncService,
  ],
  controllers: [TelemetryController],
  exports: [TelemetryService, TelemetrySyncService, TelemetryQualityService],
})
export class TelemetryModule {}
