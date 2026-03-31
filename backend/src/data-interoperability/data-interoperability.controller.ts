import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { ImportOfficeDatasetDto } from './dto/import-office-dataset.dto';
import { ValidateOfficeDatasetDto } from './dto/validate-office-dataset.dto';
import { DataInteroperabilityService } from './data-interoperability.service';

@ApiTags('Data Interoperability')
@ApiBearerAuth('access-token')
@Controller('interoperability')
export class DataInteroperabilityController {
  constructor(private readonly interoperabilityService: DataInteroperabilityService) {}

  @Get('adapters')
  @RequirePermissions('platform.modules.read')
  listAdapters() {
    return this.interoperabilityService.listAdapters();
  }

  @Get(':dataset/export')
  @RequirePermissions('platform.modules.read')
  exportDataset(
    @Param('dataset') dataset: string,
    @Query('limit') limitRaw: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    const limit = limitRaw ? Number(limitRaw) : undefined;
    return this.interoperabilityService.exportDataset(dataset, limit, user);
  }

  @Post(':dataset/import/validate')
  @RequirePermissions('platform.modules.read')
  validateImport(
    @Param('dataset') dataset: string,
    @Body() dto: ValidateOfficeDatasetDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.interoperabilityService.validateImport(dataset, dto.rows, user);
  }

  @Post(':dataset/import')
  @RequirePermissions('platform.modules.read')
  importDataset(
    @Param('dataset') dataset: string,
    @Body() dto: ImportOfficeDatasetDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.interoperabilityService.importDataset(
      dataset,
      dto.rows,
      dto.dryRun ?? true,
      user,
    );
  }
}
