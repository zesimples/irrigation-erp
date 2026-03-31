import { AuthUser } from '../common/types/auth-user';

interface CrmRegressionPort {
  createSite(customerId: string, dto: Record<string, unknown>, actorId: string): Promise<{ id: string }>;
}

interface SalesRegressionPort {
  createQuotation(dto: Record<string, unknown>, actorId: string): Promise<{ id: string }>;
  submitQuotation(quotationId: string, actorId: string): Promise<unknown>;
  approveQuotation(quotationId: string, dto: Record<string, unknown>, actorId: string): Promise<unknown>;
  convertQuotationToSalesOrder(
    quotationId: string,
    dto: Record<string, unknown>,
    actorId: string,
  ): Promise<{ id: string }>;
}

interface InventoryRegressionPort {
  reserveStockForSalesOrder(
    salesOrderId: string,
    dto: Record<string, unknown>,
    actorId: string,
  ): Promise<{ id: string }>;
  listBalances(user: AuthUser): Promise<Array<{ productId: string; quantityOnHand: number; quantityReserved: number }>>;
  upsertReorderRule(dto: Record<string, unknown>, actorId: string): Promise<unknown>;
  listAlerts(status?: string): Promise<Array<{ id: string; status: string }>>;
}

interface PurchasingRegressionPort {
  createPurchaseOrder(dto: Record<string, unknown>, actorId: string): Promise<{ id: string }>;
  issuePurchaseOrder(purchaseOrderId: string, actorId: string): Promise<unknown>;
  receivePurchaseOrder(
    purchaseOrderId: string,
    dto: Record<string, unknown>,
    actorId: string,
  ): Promise<unknown>;
  listReorderRecommendations(): Promise<Array<{ productId: string; recommendedQuantity: number }>>;
}

interface FieldServiceRegressionPort {
  createWorkOrder(dto: Record<string, unknown>, actorId: string): Promise<{ id: string }>;
  assignTechnician(workOrderId: string, dto: Record<string, unknown>, actorId: string): Promise<unknown>;
  startWorkOrder(workOrderId: string, actorId: string): Promise<unknown>;
  completeMaintenanceOrRepair(
    workOrderId: string,
    dto: Record<string, unknown>,
    actorId: string,
  ): Promise<unknown>;
}

interface InstalledAssetsRegressionPort {
  completeInstallationFromWorkOrder(
    workOrderId: string,
    dto: Record<string, unknown>,
    actorId: string,
  ): Promise<{ installedAssetIds: string[] }>;
  getAsset(assetId: string, user: AuthUser): Promise<{ id: string; serialUnitId?: string | null }>;
  replaceAssetSerialChain(
    assetId: string,
    dto: Record<string, unknown>,
    actorId: string,
    user: AuthUser,
  ): Promise<{ id: string; serialUnitId?: string | null }>;
}

interface TimelineRegressionPort {
  getTimeline(entityType: string, entityId: string, take?: number): Promise<Array<{ kind: string }>>;
}

export class CriticalWorkflowRegressionService {
  constructor(
    private readonly crmService: CrmRegressionPort,
    private readonly salesService: SalesRegressionPort,
    private readonly inventoryService: InventoryRegressionPort,
    private readonly purchasingService: PurchasingRegressionPort,
    private readonly fieldService: FieldServiceRegressionPort,
    private readonly installedAssetsService: InstalledAssetsRegressionPort,
    private readonly timelineService: TimelineRegressionPort,
  ) {}

  async workflow1ClientPropertyQuotationToReservation(
    input: {
      customerId: string;
      site?: {
        siteCode: string;
        siteName: string;
      };
      quotation: Record<string, unknown>;
      reservation: Record<string, unknown>;
    },
    actorId: string,
  ) {
    const createdSite = input.site
      ? await this.crmService.createSite(input.customerId, input.site, actorId)
      : undefined;

    const quotation = await this.salesService.createQuotation(
      {
        ...input.quotation,
        customerId: input.customerId,
        siteId: createdSite?.id,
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
      input.reservation,
      actorId,
    );

    return {
      siteId: createdSite?.id,
      quotationId: quotation.id,
      salesOrderId: salesOrder.id,
      reservationId: reservation.id,
    };
  }

  async workflow2PoToGoodsReceiptInventoryAvailability(
    input: {
      purchaseOrder: Record<string, unknown>;
      receipt: Record<string, unknown>;
      expectedProductIds: string[];
    },
    actorId: string,
    user: AuthUser,
  ) {
    const purchaseOrder = await this.purchasingService.createPurchaseOrder(
      input.purchaseOrder,
      actorId,
    );

    await this.purchasingService.issuePurchaseOrder(purchaseOrder.id, actorId);
    await this.purchasingService.receivePurchaseOrder(
      purchaseOrder.id,
      input.receipt,
      actorId,
    );

    const balances = await this.inventoryService.listBalances(user);
    const availableProductIds = new Set(
      balances
        .filter((balance) => balance.quantityOnHand - balance.quantityReserved > 0)
        .map((balance) => balance.productId),
    );

    return {
      purchaseOrderId: purchaseOrder.id,
      availabilityChecks: input.expectedProductIds.map((productId) => ({
        productId,
        available: availableProductIds.has(productId),
      })),
    };
  }

  async workflow3ReservedSerialToInstallation(
    input: {
      salesOrderId: string;
      reservation: Record<string, unknown>;
      workOrder: Record<string, unknown>;
      technicianUserId: string;
      installationNotes?: string;
    },
    actorId: string,
  ) {
    const reservation = await this.inventoryService.reserveStockForSalesOrder(
      input.salesOrderId,
      input.reservation,
      actorId,
    );

    const workOrder = await this.fieldService.createWorkOrder(
      {
        ...input.workOrder,
        salesOrderId: input.salesOrderId,
        type: 'INSTALLATION',
      },
      actorId,
    );

    await this.fieldService.assignTechnician(
      workOrder.id,
      { technicianUserId: input.technicianUserId },
      actorId,
    );
    await this.fieldService.startWorkOrder(workOrder.id, actorId);

    const completion = await this.installedAssetsService.completeInstallationFromWorkOrder(
      workOrder.id,
      {
        notes: input.installationNotes ?? 'Regression suite installation closure',
      },
      actorId,
    );

    return {
      reservationId: reservation.id,
      workOrderId: workOrder.id,
      installedAssetIds: completion.installedAssetIds,
    };
  }

  async workflow4InstalledAssetToInterventionHistory(
    input: {
      customerId: string;
      siteId?: string;
      installedAssetId: string;
      technicianUserId: string;
    },
    actorId: string,
  ) {
    const workOrder = await this.fieldService.createWorkOrder(
      {
        type: 'MAINTENANCE',
        customerId: input.customerId,
        siteId: input.siteId,
        installedAssetId: input.installedAssetId,
        description: 'Regression suite maintenance intervention',
      },
      actorId,
    );

    await this.fieldService.assignTechnician(
      workOrder.id,
      { technicianUserId: input.technicianUserId },
      actorId,
    );
    await this.fieldService.startWorkOrder(workOrder.id, actorId);
    await this.fieldService.completeMaintenanceOrRepair(
      workOrder.id,
      {
        completionNotes: 'Regression suite closure',
        closeReport: {
          photos: [{ uri: 'photo://regression-proof.jpg' }],
          signature: { signer: 'Technician', signedAt: new Date().toISOString() },
        },
      },
      actorId,
    );

    const timeline = await this.timelineService.getTimeline(
      'INSTALLED_ASSET',
      input.installedAssetId,
      30,
    );

    return {
      workOrderId: workOrder.id,
      hasAssetHistory: timeline.some((entry) => entry.kind === 'asset_event'),
    };
  }

  async workflow5LowStockToPurchasingAlert(
    input: {
      reorderRule: Record<string, unknown>;
    },
    actorId: string,
  ) {
    await this.inventoryService.upsertReorderRule(input.reorderRule, actorId);

    const [alerts, recommendations] = await Promise.all([
      this.inventoryService.listAlerts('OPEN'),
      this.purchasingService.listReorderRecommendations(),
    ]);

    return {
      openAlerts: alerts.length,
      recommendations: recommendations.length,
      recommendedProducts: recommendations.map((entry) => entry.productId),
    };
  }

  async workflow6ReplacementChainSerialHistory(
    input: {
      assetId: string;
      newSerialUnitId: string;
      reason: string;
    },
    actorId: string,
    user: AuthUser,
  ) {
    const updatedAsset = await this.installedAssetsService.replaceAssetSerialChain(
      input.assetId,
      {
        newSerialUnitId: input.newSerialUnitId,
        reason: input.reason,
      },
      actorId,
      user,
    );

    const refreshed = await this.installedAssetsService.getAsset(input.assetId, user);

    return {
      assetId: updatedAsset.id,
      serialUnitId: refreshed.serialUnitId,
    };
  }
}
