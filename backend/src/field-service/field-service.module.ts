import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { DomainFiltersModule } from '../domain-filters/domain-filters.module';
import { KpiSnapshotsModule } from '../kpi-snapshots/kpi-snapshots.module';
import { StateMachineModule } from '../state-machine/state-machine.module';
import { FieldServiceController } from './field-service.controller';
import { FieldServiceTechniciansController } from './field-service-technicians.controller';
import { FieldServiceService } from './field-service.service';

@Module({
  imports: [AuditModule, DomainFiltersModule, StateMachineModule, KpiSnapshotsModule],
  providers: [FieldServiceService],
  controllers: [FieldServiceController, FieldServiceTechniciansController],
  exports: [FieldServiceService],
})
export class FieldServiceModule {}
