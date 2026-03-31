import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { CreateTechnicianDto } from './dto/create-technician.dto';
import { FieldServiceService } from './field-service.service';

@ApiTags('Field Service')
@ApiBearerAuth('access-token')
@Controller('field-service/technicians')
export class FieldServiceTechniciansController {
  constructor(private readonly fieldService: FieldServiceService) {}

  @Get()
  @RequirePermissions('field_service.work_orders.read')
  listTechnicians() {
    return this.fieldService.listTechnicians();
  }

  @Post()
  @RequirePermissions('field_service.assignments.write')
  createTechnician(
    @Body() dto: CreateTechnicianDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.createTechnician(dto, user.id);
  }

  @Post(':userId/van-location')
  @RequirePermissions('field_service.assignments.write')
  createVanLocation(
    @Param('userId') userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.createVanLocation(userId, user.id);
  }

  @Patch(':userId')
  @RequirePermissions('field_service.assignments.write')
  setActive(
    @Param('userId') userId: string,
    @Body() body: { active: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    return this.fieldService.setTechnicianActive(userId, body.active, user.id);
  }
}
