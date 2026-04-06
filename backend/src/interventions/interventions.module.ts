import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { InterventionsController } from './interventions.controller';
import { InterventionsService } from './interventions.service';
import { ProposalsService } from './proposals.service';

@Module({
  imports: [AuditModule],
  providers: [InterventionsService, ProposalsService],
  controllers: [InterventionsController],
  exports: [InterventionsService, ProposalsService],
})
export class InterventionsModule {}
