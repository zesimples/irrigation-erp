import { Module } from '@nestjs/common';
import { DomainFilterDslService } from './domain-filter-dsl.service';
import { DomainFiltersController } from './domain-filters.controller';
import { DomainFiltersService } from './domain-filters.service';

@Module({
  providers: [DomainFilterDslService, DomainFiltersService],
  controllers: [DomainFiltersController],
  exports: [DomainFiltersService],
})
export class DomainFiltersModule {}
