import { CriticalWorkflowRegressionService } from '../../src/workflows/critical-workflow-regression.service';

const testUser = {
  id: 'user-1',
  email: 'ops@example.com',
  fullName: 'Ops User',
  roles: ['ADMIN'],
  permissions: ['*'],
  tokenVersion: 1,
};

describe('CriticalWorkflowRegressionService', () => {
  it('covers flow 1: Client -> Property -> Quotation -> SO -> Reservation', async () => {
    const service = new CriticalWorkflowRegressionService(
      {
        createSite: jest.fn().mockResolvedValue({ id: 'site-1' }),
      },
      {
        createQuotation: jest.fn().mockResolvedValue({ id: 'quote-1' }),
        submitQuotation: jest.fn().mockResolvedValue({}),
        approveQuotation: jest.fn().mockResolvedValue({}),
        convertQuotationToSalesOrder: jest.fn().mockResolvedValue({ id: 'so-1' }),
      },
      {
        reserveStockForSalesOrder: jest.fn().mockResolvedValue({ id: 'res-1' }),
        listBalances: jest.fn().mockResolvedValue([]),
        upsertReorderRule: jest.fn().mockResolvedValue({}),
        listAlerts: jest.fn().mockResolvedValue([]),
      },
      {
        createPurchaseOrder: jest.fn().mockResolvedValue({ id: 'po-1' }),
        issuePurchaseOrder: jest.fn().mockResolvedValue({}),
        receivePurchaseOrder: jest.fn().mockResolvedValue({}),
        listReorderRecommendations: jest.fn().mockResolvedValue([]),
      },
      {
        createWorkOrder: jest.fn().mockResolvedValue({ id: 'wo-1' }),
        assignTechnician: jest.fn().mockResolvedValue({}),
        startWorkOrder: jest.fn().mockResolvedValue({}),
        completeMaintenanceOrRepair: jest.fn().mockResolvedValue({}),
      },
      {
        completeInstallationFromWorkOrder: jest
          .fn()
          .mockResolvedValue({ installedAssetIds: ['asset-1'] }),
        getAsset: jest.fn().mockResolvedValue({ id: 'asset-1', serialUnitId: 'serial-1' }),
        replaceAssetSerialChain: jest
          .fn()
          .mockResolvedValue({ id: 'asset-1', serialUnitId: 'serial-2' }),
      },
      {
        getTimeline: jest.fn().mockResolvedValue([]),
      },
    );

    const result = await service.workflow1ClientPropertyQuotationToReservation(
      {
        customerId: 'customer-1',
        site: {
          siteCode: 'SITE-01',
          siteName: 'Main Farm',
        },
        quotation: {
          currency: 'EUR',
          items: [
            {
              productId: 'prod-1',
              quantity: 1,
              unitPrice: 50,
              taxRate: 23,
            },
          ],
        },
        reservation: {
          warehouseId: 'warehouse-1',
        },
      },
      'actor-1',
    );

    expect(result).toEqual({
      siteId: 'site-1',
      quotationId: 'quote-1',
      salesOrderId: 'so-1',
      reservationId: 'res-1',
    });
  });

  it('covers flow 2: PO -> Goods Receipt -> Inventory Availability', async () => {
    const inventoryPort = {
      reserveStockForSalesOrder: jest.fn(),
      listBalances: jest.fn().mockResolvedValue([
        {
          productId: 'prod-a',
          quantityOnHand: 10,
          quantityReserved: 0,
        },
      ]),
      upsertReorderRule: jest.fn(),
      listAlerts: jest.fn(),
    };

    const purchasingPort = {
      createPurchaseOrder: jest.fn().mockResolvedValue({ id: 'po-10' }),
      issuePurchaseOrder: jest.fn().mockResolvedValue({}),
      receivePurchaseOrder: jest.fn().mockResolvedValue({ id: 'grn-10' }),
      listReorderRecommendations: jest.fn().mockResolvedValue([]),
    };

    const service = new CriticalWorkflowRegressionService(
      { createSite: jest.fn() },
      {
        createQuotation: jest.fn(),
        submitQuotation: jest.fn(),
        approveQuotation: jest.fn(),
        convertQuotationToSalesOrder: jest.fn(),
      },
      inventoryPort,
      purchasingPort,
      {
        createWorkOrder: jest.fn(),
        assignTechnician: jest.fn(),
        startWorkOrder: jest.fn(),
        completeMaintenanceOrRepair: jest.fn(),
      },
      {
        completeInstallationFromWorkOrder: jest.fn(),
        getAsset: jest.fn(),
        replaceAssetSerialChain: jest.fn(),
      },
      { getTimeline: jest.fn() },
    );

    const result = await service.workflow2PoToGoodsReceiptInventoryAvailability(
      {
        purchaseOrder: {
          supplierId: 'sup-1',
          warehouseId: 'wh-1',
          items: [],
        },
        receipt: {
          lines: [],
        },
        expectedProductIds: ['prod-a', 'prod-b'],
      },
      'actor-1',
      testUser,
    );

    expect(purchasingPort.issuePurchaseOrder).toHaveBeenCalledWith('po-10', 'actor-1');
    expect(result.availabilityChecks).toEqual([
      { productId: 'prod-a', available: true },
      { productId: 'prod-b', available: false },
    ]);
  });

  it('covers flow 3: Reserved Serial -> Assignment -> Installation -> Installed Asset', async () => {
    const fieldPort = {
      createWorkOrder: jest.fn().mockResolvedValue({ id: 'wo-install' }),
      assignTechnician: jest.fn().mockResolvedValue({}),
      startWorkOrder: jest.fn().mockResolvedValue({}),
      completeMaintenanceOrRepair: jest.fn().mockResolvedValue({}),
    };

    const installedPort = {
      completeInstallationFromWorkOrder: jest
        .fn()
        .mockResolvedValue({ installedAssetIds: ['asset-10', 'asset-11'] }),
      getAsset: jest.fn(),
      replaceAssetSerialChain: jest.fn(),
    };

    const service = new CriticalWorkflowRegressionService(
      { createSite: jest.fn() },
      {
        createQuotation: jest.fn(),
        submitQuotation: jest.fn(),
        approveQuotation: jest.fn(),
        convertQuotationToSalesOrder: jest.fn(),
      },
      {
        reserveStockForSalesOrder: jest.fn().mockResolvedValue({ id: 'res-10' }),
        listBalances: jest.fn(),
        upsertReorderRule: jest.fn(),
        listAlerts: jest.fn(),
      },
      {
        createPurchaseOrder: jest.fn(),
        issuePurchaseOrder: jest.fn(),
        receivePurchaseOrder: jest.fn(),
        listReorderRecommendations: jest.fn(),
      },
      fieldPort,
      installedPort,
      { getTimeline: jest.fn() },
    );

    const result = await service.workflow3ReservedSerialToInstallation(
      {
        salesOrderId: 'so-10',
        reservation: { sourceLocationId: 'loc-1' },
        workOrder: {
          customerId: 'customer-1',
          description: 'Install chain',
        },
        technicianUserId: 'tech-1',
      },
      'actor-1',
    );

    expect(result).toEqual({
      reservationId: 'res-10',
      workOrderId: 'wo-install',
      installedAssetIds: ['asset-10', 'asset-11'],
    });
    expect(fieldPort.assignTechnician).toHaveBeenCalledWith(
      'wo-install',
      { technicianUserId: 'tech-1' },
      'actor-1',
    );
  });

  it('covers flow 4: Installed Asset -> Work Order -> Intervention History', async () => {
    const timelinePort = {
      getTimeline: jest.fn().mockResolvedValue([
        { kind: 'note' },
        { kind: 'asset_event' },
      ]),
    };

    const service = new CriticalWorkflowRegressionService(
      { createSite: jest.fn() },
      {
        createQuotation: jest.fn(),
        submitQuotation: jest.fn(),
        approveQuotation: jest.fn(),
        convertQuotationToSalesOrder: jest.fn(),
      },
      {
        reserveStockForSalesOrder: jest.fn(),
        listBalances: jest.fn(),
        upsertReorderRule: jest.fn(),
        listAlerts: jest.fn(),
      },
      {
        createPurchaseOrder: jest.fn(),
        issuePurchaseOrder: jest.fn(),
        receivePurchaseOrder: jest.fn(),
        listReorderRecommendations: jest.fn(),
      },
      {
        createWorkOrder: jest.fn().mockResolvedValue({ id: 'wo-maint-1' }),
        assignTechnician: jest.fn().mockResolvedValue({}),
        startWorkOrder: jest.fn().mockResolvedValue({}),
        completeMaintenanceOrRepair: jest.fn().mockResolvedValue({}),
      },
      {
        completeInstallationFromWorkOrder: jest.fn(),
        getAsset: jest.fn(),
        replaceAssetSerialChain: jest.fn(),
      },
      timelinePort,
    );

    const result = await service.workflow4InstalledAssetToInterventionHistory(
      {
        customerId: 'customer-1',
        siteId: 'site-1',
        installedAssetId: 'asset-1',
        technicianUserId: 'tech-1',
      },
      'actor-1',
    );

    expect(result).toEqual({
      workOrderId: 'wo-maint-1',
      hasAssetHistory: true,
    });
    expect(timelinePort.getTimeline).toHaveBeenCalledWith('INSTALLED_ASSET', 'asset-1', 30);
  });

  it('covers flow 5: Low Stock -> Purchasing Alert', async () => {
    const inventoryPort = {
      reserveStockForSalesOrder: jest.fn(),
      listBalances: jest.fn(),
      upsertReorderRule: jest.fn().mockResolvedValue({ id: 'rule-1' }),
      listAlerts: jest.fn().mockResolvedValue([{ id: 'alert-1', status: 'OPEN' }]),
    };

    const purchasingPort = {
      createPurchaseOrder: jest.fn(),
      issuePurchaseOrder: jest.fn(),
      receivePurchaseOrder: jest.fn(),
      listReorderRecommendations: jest
        .fn()
        .mockResolvedValue([{ productId: 'prod-1', recommendedQuantity: 5 }]),
    };

    const service = new CriticalWorkflowRegressionService(
      { createSite: jest.fn() },
      {
        createQuotation: jest.fn(),
        submitQuotation: jest.fn(),
        approveQuotation: jest.fn(),
        convertQuotationToSalesOrder: jest.fn(),
      },
      inventoryPort,
      purchasingPort,
      {
        createWorkOrder: jest.fn(),
        assignTechnician: jest.fn(),
        startWorkOrder: jest.fn(),
        completeMaintenanceOrRepair: jest.fn(),
      },
      {
        completeInstallationFromWorkOrder: jest.fn(),
        getAsset: jest.fn(),
        replaceAssetSerialChain: jest.fn(),
      },
      { getTimeline: jest.fn() },
    );

    const result = await service.workflow5LowStockToPurchasingAlert(
      {
        reorderRule: {
          productId: 'prod-1',
          locationId: 'loc-1',
          threshold: 20,
        },
      },
      'actor-1',
    );

    expect(result).toEqual({
      openAlerts: 1,
      recommendations: 1,
      recommendedProducts: ['prod-1'],
    });
  });

  it('covers flow 6: Replacement chain old/new serial history update', async () => {
    const installedPort = {
      completeInstallationFromWorkOrder: jest.fn(),
      getAsset: jest.fn().mockResolvedValue({ id: 'asset-1', serialUnitId: 'serial-new' }),
      replaceAssetSerialChain: jest
        .fn()
        .mockResolvedValue({ id: 'asset-1', serialUnitId: 'serial-new' }),
    };

    const service = new CriticalWorkflowRegressionService(
      { createSite: jest.fn() },
      {
        createQuotation: jest.fn(),
        submitQuotation: jest.fn(),
        approveQuotation: jest.fn(),
        convertQuotationToSalesOrder: jest.fn(),
      },
      {
        reserveStockForSalesOrder: jest.fn(),
        listBalances: jest.fn(),
        upsertReorderRule: jest.fn(),
        listAlerts: jest.fn(),
      },
      {
        createPurchaseOrder: jest.fn(),
        issuePurchaseOrder: jest.fn(),
        receivePurchaseOrder: jest.fn(),
        listReorderRecommendations: jest.fn(),
      },
      {
        createWorkOrder: jest.fn(),
        assignTechnician: jest.fn(),
        startWorkOrder: jest.fn(),
        completeMaintenanceOrRepair: jest.fn(),
      },
      installedPort,
      { getTimeline: jest.fn() },
    );

    const result = await service.workflow6ReplacementChainSerialHistory(
      {
        assetId: 'asset-1',
        newSerialUnitId: 'serial-new',
        reason: 'replacement chain integrity validation',
      },
      'actor-1',
      testUser,
    );

    expect(installedPort.replaceAssetSerialChain).toHaveBeenCalledWith(
      'asset-1',
      {
        newSerialUnitId: 'serial-new',
        reason: 'replacement chain integrity validation',
      },
      'actor-1',
      testUser,
    );
    expect(result.serialUnitId).toBe('serial-new');
  });
});
