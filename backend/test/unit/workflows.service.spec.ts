import { WorkflowsService } from '../../src/workflows/workflows.service';

describe('WorkflowsService', () => {
  it('orchestrates the full client-to-maintenance flow in sequence', async () => {
    const salesService = {
      createQuotation: jest.fn().mockResolvedValue({ id: 'q1' }),
      submitQuotation: jest.fn().mockResolvedValue({}),
      approveQuotation: jest.fn().mockResolvedValue({}),
      convertQuotationToSalesOrder: jest.fn().mockResolvedValue({ id: 'so1' }),
    };

    const inventoryService = {
      reserveStockForSalesOrder: jest.fn().mockResolvedValue({ id: 'res1' }),
    };

    const fieldServiceService = {
      createWorkOrder: jest
        .fn()
        .mockResolvedValueOnce({ id: 'wo-install' })
        .mockResolvedValueOnce({ id: 'wo-maint' }),
      assignTechnician: jest.fn().mockResolvedValue({}),
      startWorkOrder: jest.fn().mockResolvedValue({}),
      completeMaintenanceOrRepair: jest
        .fn()
        .mockResolvedValue({ status: 'COMPLETED' }),
    };

    const installedAssetsService = {
      completeInstallationFromWorkOrder: jest
        .fn()
        .mockResolvedValue({ installedAssetIds: ['asset-1', 'asset-2'] }),
    };

    const service = new WorkflowsService(
      salesService as never,
      inventoryService as never,
      fieldServiceService as never,
      installedAssetsService as never,
    );

    const response = await service.runClientToMaintenanceFlow(
      {
        customerId: 'customer-1',
        warehouseId: 'warehouse-1',
        technicianUserId: 'tech-1',
        items: [
          {
            productId: 'product-1',
            quantity: 2,
            unitPrice: 100,
            taxRate: 23,
          },
        ],
      },
      'actor-1',
    );

    expect(salesService.createQuotation).toHaveBeenCalledTimes(1);
    expect(salesService.submitQuotation).toHaveBeenCalledWith('q1', 'actor-1');
    expect(salesService.approveQuotation).toHaveBeenCalledWith('q1', {}, 'actor-1');
    expect(salesService.convertQuotationToSalesOrder).toHaveBeenCalledWith(
      'q1',
      {},
      'actor-1',
    );

    expect(inventoryService.reserveStockForSalesOrder).toHaveBeenCalledWith(
      'so1',
      { warehouseId: 'warehouse-1' },
      'actor-1',
    );

    expect(fieldServiceService.createWorkOrder).toHaveBeenCalledTimes(2);
    expect(installedAssetsService.completeInstallationFromWorkOrder).toHaveBeenCalledWith(
      'wo-install',
      { notes: 'Installed through automated core flow' },
      'actor-1',
    );

    expect(response).toEqual(
      expect.objectContaining({
        quotationId: 'q1',
        salesOrderId: 'so1',
        reservationId: 'res1',
        installationWorkOrderId: 'wo-install',
        maintenanceWorkOrderId: 'wo-maint',
        maintenanceStatus: 'COMPLETED',
      }),
    );
  });
});
