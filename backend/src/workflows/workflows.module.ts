import { Module } from '@nestjs/common';
import { FieldServiceModule } from '../field-service/field-service.module';
import { InstalledAssetsModule } from '../installed-assets/installed-assets.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SalesModule } from '../sales/sales.module';
import { WorkflowsController } from './workflows.controller';
import { WorkflowsService } from './workflows.service';

@Module({
  imports: [SalesModule, InventoryModule, FieldServiceModule, InstalledAssetsModule],
  providers: [WorkflowsService],
  controllers: [WorkflowsController],
})
export class WorkflowsModule {}
