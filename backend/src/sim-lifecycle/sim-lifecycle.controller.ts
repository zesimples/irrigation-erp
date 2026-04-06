import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { AssignSimDto } from './dto/assign-sim.dto';
import { CreateSimCardDto } from './dto/create-sim-card.dto';
import { SetInstallationDateDto } from './dto/set-installation-date.dto';
import { UpdateSimStatusDto } from './dto/update-sim-status.dto';
import { SimLifecycleService } from './sim-lifecycle.service';

@ApiTags('SIM Lifecycle')
@ApiBearerAuth('access-token')
@Controller('sim-lifecycle')
export class SimLifecycleController {
  constructor(private readonly service: SimLifecycleService) {}

  // ─── SIM Cards ─────────────────────────────────────────────────────────────

  @Post('sims')
  @RequirePermissions('installed_assets.write')
  @ApiOperation({ summary: 'Register a new SIM card' })
  createSim(@Body() dto: CreateSimCardDto, @CurrentUser() user: AuthUser) {
    return this.service.createSim(dto, user);
  }

  @Get('sims')
  @RequirePermissions('installed_assets.read')
  @ApiOperation({ summary: 'List all SIM cards' })
  listSims() {
    return this.service.listSims();
  }

  @Get('sims/:iccid')
  @RequirePermissions('installed_assets.read')
  @ApiOperation({ summary: 'Get a SIM card with swap history' })
  getSim(@Param('iccid') iccid: string) {
    return this.service.getSim(iccid);
  }

  @Patch('sims/:iccid/status')
  @RequirePermissions('installed_assets.write')
  @ApiOperation({ summary: 'Update SIM card status (Active/Suspended/Retired)' })
  updateSimStatus(
    @Param('iccid') iccid: string,
    @Body() dto: UpdateSimStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateSimStatus(iccid, dto, user);
  }

  // ─── Asset ↔ SIM assignment ─────────────────────────────────────────────────

  @Post('assets/:assetId/assign-sim')
  @RequirePermissions('installed_assets.write')
  @ApiOperation({ summary: 'Assign a SIM card to an installed asset' })
  assignSim(
    @Param('assetId') assetId: string,
    @Body() dto: AssignSimDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.assignSimToAsset(assetId, dto, user);
  }

  @Delete('assets/:assetId/sim')
  @RequirePermissions('installed_assets.write')
  @ApiOperation({ summary: 'Remove the SIM assignment from an asset' })
  unassignSim(
    @Param('assetId') assetId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.unassignSim(assetId, user);
  }

  @Get('assets/:assetId/sim-history')
  @RequirePermissions('installed_assets.read')
  @ApiOperation({ summary: 'Get SIM swap history for an asset' })
  simHistory(@Param('assetId') assetId: string) {
    return this.service.getSimSwapHistory(assetId);
  }

  // ─── Installation date ──────────────────────────────────────────────────────

  @Patch('assets/:assetId/installation-date')
  @RequirePermissions('installed_assets.write')
  @ApiOperation({ summary: 'Set field installation date (triggers billing schedule)' })
  setInstallationDate(
    @Param('assetId') assetId: string,
    @Body() dto: SetInstallationDateDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.setInstallationDate(assetId, dto, user);
  }

  // ─── Connectivity anomaly detection ────────────────────────────────────────

  @Get('connectivity-anomalies')
  @RequirePermissions('installed_assets.read')
  @ApiOperation({
    summary:
      'Detect assets where SIM is suspended but device is still reporting (carrier-side issue)',
  })
  connectivityAnomalies() {
    return this.service.detectConnectivityAnomalies();
  }
}
