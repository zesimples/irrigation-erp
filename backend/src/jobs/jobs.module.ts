import { Module } from '@nestjs/common';
import { KpiSnapshotsModule } from '../kpi-snapshots/kpi-snapshots.module';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';

@Module({
  imports: [KpiSnapshotsModule],
  providers: [JobsService],
  controllers: [JobsController],
  exports: [JobsService],
})
export class JobsModule {}
