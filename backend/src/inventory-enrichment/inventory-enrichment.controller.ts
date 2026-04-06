import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { UpdateProductEnrichmentDto } from './dto/update-product-enrichment.dto';
import { InventoryEnrichmentService } from './inventory-enrichment.service';

@ApiTags('Inventory Enrichment')
@ApiBearerAuth('access-token')
@Controller('inventory-enrichment')
export class InventoryEnrichmentController {
  constructor(private readonly service: InventoryEnrichmentService) {}

  @Get('products')
  @RequirePermissions('inventory.read')
  listProducts() {
    return this.service.listProducts();
  }

  @Get('products/:productId')
  @RequirePermissions('inventory.read')
  getProduct(@Param('productId') productId: string) {
    return this.service.getProduct(productId);
  }

  @Patch('products/:productId/enrichment')
  @RequirePermissions('inventory.write')
  updateEnrichment(
    @Param('productId') productId: string,
    @Body() dto: UpdateProductEnrichmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateEnrichment(productId, dto, user);
  }

  @Get('stock-alerts')
  @RequirePermissions('inventory.read')
  enrichedStockAlerts() {
    return this.service.listEnrichedStockAlerts();
  }
}
