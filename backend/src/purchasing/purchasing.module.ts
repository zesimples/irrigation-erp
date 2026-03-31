import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { KpiSnapshotsModule } from '../kpi-snapshots/kpi-snapshots.module';
import { StateMachineModule } from '../state-machine/state-machine.module';
import { PurchasingController } from './purchasing.controller';
import { PurchasingService } from './purchasing.service';

@Module({
  imports: [AuditModule, StateMachineModule, KpiSnapshotsModule],
  providers: [PurchasingService],
  controllers: [PurchasingController],
  exports: [PurchasingService],
})
export class PurchasingModule {}
