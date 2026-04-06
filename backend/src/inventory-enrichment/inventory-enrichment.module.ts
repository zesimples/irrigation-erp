import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { InventoryEnrichmentController } from './inventory-enrichment.controller';
import { InventoryEnrichmentService } from './inventory-enrichment.service';

@Module({
  imports: [AuditModule],
  providers: [InventoryEnrichmentService],
  controllers: [InventoryEnrichmentController],
  exports: [InventoryEnrichmentService],
})
export class InventoryEnrichmentModule {}
