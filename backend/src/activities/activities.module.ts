import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { KpiSnapshotsModule } from '../kpi-snapshots/kpi-snapshots.module';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';

@Module({
  imports: [AuditModule, KpiSnapshotsModule],
  providers: [ActivitiesService],
  controllers: [ActivitiesController],
  exports: [ActivitiesService],
})
export class ActivitiesModule {}
