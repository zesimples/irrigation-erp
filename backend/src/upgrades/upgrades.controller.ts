import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { UpgradesService } from './upgrades.service';

@ApiTags('Upgrades')
@ApiBearerAuth('access-token')
@Controller('upgrades')
export class UpgradesController {
  constructor(private readonly upgradesService: UpgradesService) {}

  @Get('registry')
  @RequirePermissions('upgrades.read')
  registry() {
    return this.upgradesService.listRegistry();
  }

  @Get('readiness')
  @RequirePermissions('upgrades.read')
  readiness() {
    return this.upgradesService.getReadiness();
  }

  @Post('run')
  @RequirePermissions('upgrades.execute')
  run(@Body('version') version: string, @CurrentUser() user: AuthUser) {
    return this.upgradesService.runUpgrade(version, user.id);
  }
}
