import { Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { KpiSnapshotsService } from './kpi-snapshots.service';

@ApiTags('Dashboard')
@ApiBearerAuth('access-token')
@Controller('dashboard')
export class KpiSnapshotsController {
  constructor(private readonly kpiSnapshotsService: KpiSnapshotsService) {}

  @Get('kpi-snapshot')
  @RequirePermissions('dashboard.read')
  getSnapshot() {
    return this.kpiSnapshotsService.getGlobal();
  }

  @Post('kpi-snapshot/refresh')
  @RequirePermissions('dashboard.refresh')
  refreshSnapshot() {
    return this.kpiSnapshotsService.refreshGlobal();
  }

  @Get('irrigation-kpi-snapshot')
  @RequirePermissions('dashboard.read')
  getIrrigationSnapshot() {
    return this.kpiSnapshotsService.getIrrigationMaterializedSnapshot();
  }

  @Post('irrigation-kpi-snapshot/refresh')
  @RequirePermissions('dashboard.refresh')
  refreshIrrigationSnapshot() {
    return this.kpiSnapshotsService.refreshIrrigationMaterializedSnapshot();
  }
}
