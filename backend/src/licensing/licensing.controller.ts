import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { CreateLicenseDto } from './dto/create-license.dto';
import { LicensingService } from './licensing.service';

@ApiTags('Software Licensing')
@ApiBearerAuth('access-token')
@Controller('licensing')
export class LicensingController {
  constructor(private readonly service: LicensingService) {}

  @Post()
  @RequirePermissions('licensing.write')
  @ApiOperation({ summary: 'Activate an app license for an installed asset' })
  create(@Body() dto: CreateLicenseDto, @CurrentUser() user: AuthUser) {
    return this.service.createLicense(dto, user);
  }

  @Get()
  @RequirePermissions('licensing.read')
  @ApiQuery({ name: 'customerId', required: false })
  @ApiOperation({ summary: 'List app licenses' })
  list(@Query('customerId') customerId?: string) {
    return this.service.listLicenses(customerId);
  }

  @Get(':licenseId')
  @RequirePermissions('licensing.read')
  @ApiOperation({ summary: 'Get a license with full transition history' })
  get(@Param('licenseId') licenseId: string) {
    return this.service.getLicense(licenseId);
  }

  @Get('by-asset/:assetId')
  @RequirePermissions('licensing.read')
  @ApiOperation({ summary: 'Get the license for an installed asset' })
  getByAsset(@Param('assetId') assetId: string) {
    return this.service.getLicenseByAsset(assetId);
  }

  @Delete(':licenseId')
  @RequirePermissions('licensing.write')
  @ApiOperation({ summary: 'Revoke an app license' })
  revoke(
    @Param('licenseId') licenseId: string,
    @Body('reason') reason: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.revokeLicense(licenseId, reason ?? 'Manual revocation', user);
  }

  @Post('run-suspension-check')
  @RequirePermissions('licensing.write')
  @ApiOperation({ summary: 'Manually trigger the license suspension check job' })
  runCheck() {
    return this.service.runSuspensionCheck();
  }
}
