import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { IdempotencyKey } from '../common/decorators/idempotency-key.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { AddAssetCalibrationDto } from './dto/add-asset-calibration.dto';
import { CompleteInstallationDto } from './dto/complete-installation.dto';
import { ReplaceAssetSerialDto } from './dto/replace-asset-serial.dto';
import { UpdateAssetDigitalTwinDto } from './dto/update-asset-digital-twin.dto';
import { InstalledAssetsService } from './installed-assets.service';

@ApiTags('Installed Assets')
@ApiBearerAuth('access-token')
@Controller('installed-assets')
export class InstalledAssetsController {
  constructor(private readonly installedAssetsService: InstalledAssetsService) {}

  @Get()
  @RequirePermissions('installed_assets.read')
  listAssets(@CurrentUser() user: AuthUser) {
    return this.installedAssetsService.listAssets(user);
  }

  @Get(':assetId')
  @RequirePermissions('installed_assets.read')
  getAsset(@Param('assetId') assetId: string, @CurrentUser() user: AuthUser) {
    return this.installedAssetsService.getAsset(assetId, user);
  }

  @Patch(':assetId/digital-twin')
  @RequirePermissions('installed_assets.write')
  updateDigitalTwin(
    @Param('assetId') assetId: string,
    @Body() dto: UpdateAssetDigitalTwinDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.installedAssetsService.updateDigitalTwin(assetId, dto, user.id, user);
  }

  @Post(':assetId/calibrations')
  @RequirePermissions('installed_assets.write')
  addCalibration(
    @Param('assetId') assetId: string,
    @Body() dto: AddAssetCalibrationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.installedAssetsService.addCalibrationEvent(assetId, dto, user.id, user);
  }

  @Post(':assetId/replace-serial')
  @RequirePermissions('installed_assets.write')
  replaceSerial(
    @Param('assetId') assetId: string,
    @Body() dto: ReplaceAssetSerialDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.installedAssetsService.replaceAssetSerialChain(assetId, dto, user.id, user);
  }

  @Post('work-orders/:workOrderId/complete-installation')
  @RequirePermissions('installed_assets.write')
  completeInstallation(
    @Param('workOrderId') workOrderId: string,
    @Body() dto: CompleteInstallationDto,
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() idempotencyKey?: string,
  ) {
    return this.installedAssetsService.completeInstallationFromWorkOrder(
      workOrderId,
      dto,
      user.id,
      idempotencyKey,
      user,
    );
  }
}
