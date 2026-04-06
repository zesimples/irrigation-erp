import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { BillingEngineController } from './billing-engine.controller';
import { BillingEngineService } from './billing-engine.service';

@Module({
  imports: [AuditModule],
  providers: [BillingEngineService],
  controllers: [BillingEngineController],
  exports: [BillingEngineService],
})
export class BillingEngineModule {}
