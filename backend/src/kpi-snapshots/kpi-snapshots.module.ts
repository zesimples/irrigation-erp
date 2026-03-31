import { Module } from '@nestjs/common';
import { KpiSnapshotsController } from './kpi-snapshots.controller';
import { KpiSnapshotsService } from './kpi-snapshots.service';

@Module({
  providers: [KpiSnapshotsService],
  controllers: [KpiSnapshotsController],
  exports: [KpiSnapshotsService],
})
export class KpiSnapshotsModule {}
