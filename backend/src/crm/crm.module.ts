import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { DomainFiltersModule } from '../domain-filters/domain-filters.module';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';

@Module({
  imports: [AuditModule, DomainFiltersModule],
  providers: [CrmService],
  controllers: [CrmController],
  exports: [CrmService],
})
export class CrmModule {}
