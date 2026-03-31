import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { KpiSnapshotsModule } from '../kpi-snapshots/kpi-snapshots.module';
import { StateMachineModule } from '../state-machine/state-machine.module';
import { InstalledAssetsController } from './installed-assets.controller';
import { InstalledAssetsService } from './installed-assets.service';

@Module({
  imports: [AuditModule, StateMachineModule, KpiSnapshotsModule],
  providers: [InstalledAssetsService],
  controllers: [InstalledAssetsController],
  exports: [InstalledAssetsService],
})
export class InstalledAssetsModule {}
