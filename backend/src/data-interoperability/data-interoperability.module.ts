import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CustomersOfficeAdapter } from './adapters/customers-office.adapter';
import { QuoteBundlesOfficeAdapter } from './adapters/quote-bundles-office.adapter';
import { SuppliersOfficeAdapter } from './adapters/suppliers-office.adapter';
import { DataInteroperabilityController } from './data-interoperability.controller';
import { DataInteroperabilityService } from './data-interoperability.service';

@Module({
  imports: [AuditModule],
  controllers: [DataInteroperabilityController],
  providers: [
    DataInteroperabilityService,
    CustomersOfficeAdapter,
    SuppliersOfficeAdapter,
    QuoteBundlesOfficeAdapter,
  ],
  exports: [DataInteroperabilityService],
})
export class DataInteroperabilityModule {}
