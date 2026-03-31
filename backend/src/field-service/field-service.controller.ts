import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { AssignTechnicianDto } from './dto/assign-technician.dto';
import { CompleteWorkOrderDto } from './dto/complete-work-order.dto';
import { CreateServiceContractDto } from './dto/create-service-contract.dto';
import { CreateWorkOrderDto } from './dto/create-work-order.dto';
import { FieldServiceService } from './field-service.service';

@ApiTags('Field Service')
@ApiBearerAuth('access-token')
@Controller('field-service/work-orders')
export class FieldServiceController {
  constructor(private readonly fieldService: FieldServiceService) {}

  @Post()
  @RequirePermissions('field_service.work_orders.write')
  createWorkOrder(
    @Body() dto: CreateWorkOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.createWorkOrder(dto, user.id);
  }

  @Get()
  @RequirePermissions('field_service.work_orders.read')
  listWorkOrders(
    @CurrentUser() user: AuthUser,
    @Query('filterId') filterId?: string,
    @Query('domain') domain?: string,
  ) {
    return this.fieldService.listWorkOrders(user, { filterId, domain });
  }

  @Get(':workOrderId')
  @RequirePermissions('field_service.work_orders.read')
  getWorkOrder(
    @Param('workOrderId') workOrderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.getWorkOrder(workOrderId, user);
  }

  @Post(':workOrderId/assign-technician')
  @RequirePermissions('field_service.assignments.write')
  assignTechnician(
    @Param('workOrderId') workOrderId: string,
    @Body() dto: AssignTechnicianDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.assignTechnician(workOrderId, dto, user.id, user);
  }

  @Post(':workOrderId/start')
  @RequirePermissions('field_service.work_orders.write')
  startWorkOrder(
    @Param('workOrderId') workOrderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.startWorkOrder(workOrderId, user.id, user);
  }

  @Post(':workOrderId/complete')
  @RequirePermissions('field_service.work_orders.write')
  completeWorkOrder(
    @Param('workOrderId') workOrderId: string,
    @Body() dto: CompleteWorkOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.completeMaintenanceOrRepair(workOrderId, dto, user.id, user);
  }

  @Get(':workOrderId/coverage')
  @RequirePermissions('field_service.work_orders.read')
  getCoverage(
    @Param('workOrderId') workOrderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.getWorkOrderCoverage(workOrderId, user);
  }

  @Post('service-contracts')
  @RequirePermissions('field_service.work_orders.write')
  createServiceContract(
    @Body() dto: CreateServiceContractDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.createServiceContract(dto, user.id);
  }

  @Get('service-contracts/list')
  @RequirePermissions('field_service.work_orders.read')
  listServiceContracts(@Query('customerId') customerId?: string) {
    return this.fieldService.listServiceContracts(customerId);
  }
}
