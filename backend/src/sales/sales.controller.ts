import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { ApproveQuotationDto } from './dto/approve-quotation.dto';
import { ConvertQuotationDto } from './dto/convert-quotation.dto';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { SalesService } from './sales.service';

@ApiTags('Sales')
@ApiBearerAuth('access-token')
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Get('quotations')
  @RequirePermissions('sales.orders.read')
  listQuotations() {
    return this.salesService.listQuotations();
  }

  @Post('quotations')
  @RequirePermissions('sales.quotations.write')
  createQuotation(
    @Body() dto: CreateQuotationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.salesService.createQuotation(dto, user.id);
  }

  @Post('quotations/:quotationId/submit')
  @RequirePermissions('sales.quotations.write')
  submitQuotation(
    @Param('quotationId') quotationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.salesService.submitQuotation(quotationId, user.id);
  }

  @Post('quotations/:quotationId/approve')
  @RequirePermissions('sales.quotations.approve')
  approveQuotation(
    @Param('quotationId') quotationId: string,
    @Body() dto: ApproveQuotationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.salesService.approveQuotation(quotationId, dto, user.id);
  }

  @Post('quotations/:quotationId/convert-to-order')
  @RequirePermissions('sales.orders.write')
  convertQuotation(
    @Param('quotationId') quotationId: string,
    @Body() dto: ConvertQuotationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.salesService.convertQuotationToSalesOrder(quotationId, dto, user.id);
  }

  @Get('quote-bundles')
  @RequirePermissions('sales.orders.read')
  listQuoteBundles() {
    return this.salesService.listQuoteBundleTemplates();
  }

  @Get('orders')
  @RequirePermissions('sales.orders.read')
  listOrders() {
    return this.salesService.listSalesOrders();
  }

  @Get('orders/:orderId')
  @RequirePermissions('sales.orders.read')
  getOrder(@Param('orderId') orderId: string) {
    return this.salesService.getSalesOrder(orderId);
  }

  @Post('orders/:orderId/cancel')
  @RequirePermissions('sales.orders.write')
  cancelOrder(
    @Param('orderId') orderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.salesService.cancelSalesOrder(orderId, user.id);
  }
}
