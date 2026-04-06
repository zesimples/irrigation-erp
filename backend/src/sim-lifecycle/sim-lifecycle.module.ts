import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JobsModule } from '../jobs/jobs.module';
import { SimLifecycleController } from './sim-lifecycle.controller';
import { SimLifecycleService } from './sim-lifecycle.service';

@Module({
  imports: [AuditModule, JobsModule],
  providers: [SimLifecycleService],
  controllers: [SimLifecycleController],
  exports: [SimLifecycleService],
})
export class SimLifecycleModule {}
