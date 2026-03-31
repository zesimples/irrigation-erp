import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { StockAlertStatus } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { IdempotencyKey } from '../common/decorators/idempotency-key.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { AcknowledgeAlertDto } from './dto/acknowledge-alert.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { CreateStockLocationDto } from './dto/create-stock-location.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { CreateWarehouseDto } from './dto/create-warehouse.dto';
import { ReserveStockDto } from './dto/reserve-stock.dto';
import { ReturnSerialDto } from './dto/return-serial.dto';
import { StockAdjustmentDto } from './dto/stock-adjustment.dto';
import { UpsertReorderRuleDto } from './dto/upsert-reorder-rule.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory + Serial')
@ApiBearerAuth('access-token')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post('products')
  @RequirePermissions('inventory.products.write')
  createProduct(@Body() dto: CreateProductDto, @CurrentUser() user: AuthUser) {
    return this.inventoryService.createProduct(dto, user.id);
  }

  @Post('warehouses')
  @RequirePermissions('inventory.warehouses.write')
  createWarehouse(
    @Body() dto: CreateWarehouseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.inventoryService.createWarehouse(dto, user.id);
  }

  @Post('locations')
  @RequirePermissions('inventory.locations.write')
  createLocation(
    @Body() dto: CreateStockLocationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.inventoryService.createStockLocation(dto, user.id);
  }

  @Get('locations')
  @RequirePermissions('inventory.locations.read')
  listLocations() {
    return this.inventoryService.listStockLocations();
  }

  @Post('stock/adjust-inbound')
  @RequirePermissions('inventory.stock.write')
  adjustInbound(
    @Body() dto: StockAdjustmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.inventoryService.adjustInboundStock(dto, user.id);
  }

  @Post('sales-orders/:salesOrderId/reserve')
  @RequirePermissions('inventory.reservations.write')
  reserveOrderStock(
    @Param('salesOrderId') salesOrderId: string,
    @Body() dto: ReserveStockDto,
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() idempotencyKey?: string,
  ) {
    return this.inventoryService.reserveStockForSalesOrder(
      salesOrderId,
      dto,
      user.id,
      idempotencyKey,
    );
  }

  @Post('transfers')
  @RequirePermissions('inventory.transfers.write')
  createTransfer(
    @Body() dto: CreateTransferDto,
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() idempotencyKey?: string,
  ) {
    return this.inventoryService.createTransfer(dto, user.id, idempotencyKey);
  }

  @Post('serials/:serialUnitId/return')
  @RequirePermissions('inventory.serials.return')
  returnSerial(
    @Param('serialUnitId') serialUnitId: string,
    @Body() dto: ReturnSerialDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.inventoryService.returnSerial(serialUnitId, dto, user.id);
  }

  @Post('reorder-rules')
  @RequirePermissions('inventory.reorder_rules.write')
  upsertReorderRule(
    @Body() dto: UpsertReorderRuleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.inventoryService.upsertReorderRule(dto, user.id);
  }

  @Get('alerts')
  @RequirePermissions('inventory.alerts.read')
  listAlerts(@Query('status') status?: StockAlertStatus) {
    return this.inventoryService.listAlerts(status);
  }

  @Post('alerts/:alertId/ack')
  @RequirePermissions('inventory.alerts.ack')
  acknowledgeAlert(
    @Param('alertId') alertId: string,
    @Body() dto: AcknowledgeAlertDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.inventoryService.acknowledgeAlert(alertId, user.id, dto.note);
  }

  @Get('serials')
  @RequirePermissions('inventory.stock.read')
  listSerials(
    @Query('locationId') locationId: string,
    @Query('productId') productId: string,
  ) {
    return this.inventoryService.listSerialUnits(locationId, productId);
  }

  @Get('balances')
  @RequirePermissions('inventory.stock.read')
  listBalances(
    @CurrentUser() user: AuthUser,
    @Query('filterId') filterId?: string,
    @Query('domain') domain?: string,
  ) {
    return this.inventoryService.listBalances(user, { filterId, domain });
  }
}
