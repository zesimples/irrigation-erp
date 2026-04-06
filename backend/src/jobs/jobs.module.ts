import { Module } from '@nestjs/common';
import { BillingEngineModule } from '../billing-engine/billing-engine.module';
import { KpiSnapshotsModule } from '../kpi-snapshots/kpi-snapshots.module';
import { LicensingModule } from '../licensing/licensing.module';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';

@Module({
  imports: [KpiSnapshotsModule, BillingEngineModule, LicensingModule],
  providers: [JobsService],
  controllers: [JobsController],
  exports: [JobsService],
})
export class JobsModule {}
