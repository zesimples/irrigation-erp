import { Injectable } from '@nestjs/common';
import { FieldServiceService } from '../field-service/field-service.service';
import { InstalledAssetsService } from '../installed-assets/installed-assets.service';
import { InventoryService } from '../inventory/inventory.service';
import { SalesService } from '../sales/sales.service';
import { RunCoreFlowDto } from './dto/run-core-flow.dto';

@Injectable()
export class WorkflowsService {
  constructor(
    private readonly salesService: SalesService,
    private readonly inventoryService: InventoryService,
    private readonly fieldServiceService: FieldServiceService,
    private readonly installedAssetsService: InstalledAssetsService,
  ) {}

  async runClientToMaintenanceFlow(dto: RunCoreFlowDto, actorId: string) {
    const quotation = await this.salesService.createQuotation(
      {
        customerId: dto.customerId,
        siteId: dto.siteId,
        currency: 'EUR',
        items: dto.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          taxRate: item.taxRate,
          discountPct: 0,
        })),
      },
      actorId,
    );

    await this.salesService.submitQuotation(quotation.id, actorId);
    await this.salesService.approveQuotation(quotation.id, {}, actorId);

    const salesOrder = await this.salesService.convertQuotationToSalesOrder(
      quotation.id,
      {},
      actorId,
    );

    const reservation = await this.inventoryService.reserveStockForSalesOrder(
      salesOrder.id,
      { warehouseId: dto.warehouseId },
      actorId,
    );

    const installationWorkOrder = await this.fieldServiceService.createWorkOrder(
      {
        type: 'INSTALLATION',
        customerId: dto.customerId,
        siteId: dto.siteId,
        salesOrderId: salesOrder.id,
        description: 'Installation created by automated core ERP workflow',
      },
      actorId,
    );

    await this.fieldServiceService.assignTechnician(
      installationWorkOrder.id,
      { technicianUserId: dto.technicianUserId },
      actorId,
    );

    await this.fieldServiceService.startWorkOrder(installationWorkOrder.id, actorId);

    const installationResult =
      await this.installedAssetsService.completeInstallationFromWorkOrder(
        installationWorkOrder.id,
        { notes: 'Installed through automated core flow' },
        actorId,
      );

    const firstInstalledAssetId = installationResult.installedAssetIds[0];

    const maintenanceWorkOrder = await this.fieldServiceService.createWorkOrder(
      {
        type: 'MAINTENANCE',
        customerId: dto.customerId,
        siteId: dto.siteId,
        installedAssetId: firstInstalledAssetId,
        description:
          dto.maintenanceDescription ??
          'Preventive maintenance post-installation check.',
      },
      actorId,
    );

    await this.fieldServiceService.assignTechnician(
      maintenanceWorkOrder.id,
      { technicianUserId: dto.technicianUserId },
      actorId,
    );

    await this.fieldServiceService.startWorkOrder(maintenanceWorkOrder.id, actorId);

    const completedMaintenance =
      await this.fieldServiceService.completeMaintenanceOrRepair(
        maintenanceWorkOrder.id,
        { completionNotes: 'Maintenance completed in core flow orchestration.' },
        actorId,
      );

    return {
      quotationId: quotation.id,
      salesOrderId: salesOrder.id,
      reservationId: reservation.id,
      installationWorkOrderId: installationWorkOrder.id,
      installedAssetIds: installationResult.installedAssetIds,
      maintenanceWorkOrderId: maintenanceWorkOrder.id,
      maintenanceStatus: completedMaintenance.status,
    };
  }
}
