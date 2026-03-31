import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { IdempotencyKey } from '../common/decorators/idempotency-key.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { ReceivePurchaseOrderDto } from './dto/receive-purchase-order.dto';
import { PurchasingService } from './purchasing.service';

@ApiTags('Purchasing')
@ApiBearerAuth('access-token')
@Controller('purchasing')
export class PurchasingController {
  constructor(private readonly purchasingService: PurchasingService) {}

  @Post('suppliers')
  @RequirePermissions('purchasing.suppliers.write')
  createSupplier(@Body() dto: CreateSupplierDto, @CurrentUser() user: AuthUser) {
    return this.purchasingService.createSupplier(dto, user.id);
  }

  @Post('purchase-orders')
  @RequirePermissions('purchasing.purchase_orders.write')
  createPurchaseOrder(
    @Body() dto: CreatePurchaseOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.purchasingService.createPurchaseOrder(dto, user.id);
  }

  @Post('purchase-orders/:purchaseOrderId/issue')
  @RequirePermissions('purchasing.purchase_orders.write')
  issuePurchaseOrder(
    @Param('purchaseOrderId') purchaseOrderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.purchasingService.issuePurchaseOrder(purchaseOrderId, user.id);
  }

  @Post('purchase-orders/:purchaseOrderId/receive')
  @RequirePermissions('purchasing.receipts.write')
  receivePurchaseOrder(
    @Param('purchaseOrderId') purchaseOrderId: string,
    @Body() dto: ReceivePurchaseOrderDto,
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() idempotencyKey?: string,
  ) {
    return this.purchasingService.receivePurchaseOrder(
      purchaseOrderId,
      dto,
      user.id,
      idempotencyKey,
    );
  }

  @Get('reorder-recommendations')
  @RequirePermissions('purchasing.purchase_orders.read')
  listReorderRecommendations() {
    return this.purchasingService.listReorderRecommendations();
  }

  @Get('purchase-orders')
  @RequirePermissions('purchasing.purchase_orders.read')
  listPurchaseOrders() {
    return this.purchasingService.listPurchaseOrders();
  }

  @Post('purchase-orders/:purchaseOrderId/cancel')
  @RequirePermissions('purchasing.purchase_orders.write')
  cancelPurchaseOrder(
    @Param('purchaseOrderId') purchaseOrderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.purchasingService.cancelPurchaseOrder(purchaseOrderId, user.id);
  }
}
