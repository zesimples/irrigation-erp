import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { StateMachineService } from './state-machine.service';

@ApiTags('State Machine')
@ApiBearerAuth('access-token')
@Controller('state-machine')
export class StateMachineController {
  constructor(private readonly stateMachineService: StateMachineService) {}

  @Get(':entityType/:entityId/transitions')
  @RequirePermissions('platform.transitions.read')
  listTransitions(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
    @Query('take') take?: string,
  ) {
    return this.stateMachineService.listEntityTransitions(
      entityType.toUpperCase(),
      entityId,
      take ? Number(take) : 50,
    );
  }
}
