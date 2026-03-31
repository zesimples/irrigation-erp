import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { DomainFiltersModule } from '../domain-filters/domain-filters.module';
import { AdminScaffoldController } from './admin-scaffold.controller';
import { AdminScaffoldService } from './admin-scaffold.service';

@Module({
  imports: [AuditModule, DomainFiltersModule],
  controllers: [AdminScaffoldController],
  providers: [AdminScaffoldService],
  exports: [AdminScaffoldService],
})
export class AdminScaffoldModule {}
