import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { DomainFiltersModule } from '../domain-filters/domain-filters.module';
import { KpiSnapshotsModule } from '../kpi-snapshots/kpi-snapshots.module';
import { StateMachineModule } from '../state-machine/state-machine.module';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

@Module({
  imports: [AuditModule, DomainFiltersModule, StateMachineModule, KpiSnapshotsModule],
  providers: [InventoryService],
  controllers: [InventoryController],
  exports: [InventoryService],
})
export class InventoryModule {}
