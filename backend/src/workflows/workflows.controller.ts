import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { RunCoreFlowDto } from './dto/run-core-flow.dto';
import { WorkflowsService } from './workflows.service';

@ApiTags('Critical Workflows')
@ApiBearerAuth('access-token')
@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly workflowsService: WorkflowsService) {}

  @Post('core-flow/client-to-maintenance')
  @RequirePermissions('workflows.core_flow.execute')
  runCoreFlow(@Body() dto: RunCoreFlowDto, @CurrentUser() user: AuthUser) {
    return this.workflowsService.runClientToMaintenanceFlow(dto, user.id);
  }
}
