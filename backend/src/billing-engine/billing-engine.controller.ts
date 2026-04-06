import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { BillingEngineService } from './billing-engine.service';
import { CreateFeeCatalogueDto, UpdateFeeCatalogueDto } from './dto/create-fee-catalogue.dto';
import {
  CancelScheduleDto,
  PauseScheduleDto,
  ResumeScheduleDto,
} from './dto/override-schedule.dto';

@ApiTags('Billing Engine')
@ApiBearerAuth('access-token')
@Controller('billing-engine')
export class BillingEngineController {
  constructor(private readonly service: BillingEngineService) {}

  // ─── Service fee catalogue ──────────────────────────────────────────────────

  @Post('fees')
  @RequirePermissions('billing.write')
  @ApiOperation({ summary: 'Create a service fee catalogue entry' })
  createFee(@Body() dto: CreateFeeCatalogueDto, @CurrentUser() user: AuthUser) {
    return this.service.createFeeCatalogue(dto, user);
  }

  @Get('fees')
  @RequirePermissions('billing.read')
  @ApiOperation({ summary: 'List service fee catalogue' })
  listFees() {
    return this.service.listFeeCatalogue();
  }

  @Patch('fees/:id')
  @RequirePermissions('billing.write')
  @ApiOperation({ summary: 'Update a service fee catalogue entry' })
  updateFee(
    @Param('id') id: string,
    @Body() dto: UpdateFeeCatalogueDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateFeeCatalogue(id, dto, user);
  }

  // ─── Billing schedules ──────────────────────────────────────────────────────

  @Get('schedules/asset/:assetId')
  @RequirePermissions('billing.read')
  @ApiOperation({ summary: 'Get billing schedule for an installed asset' })
  getSchedule(@Param('assetId') assetId: string) {
    return this.service.getScheduleForAsset(assetId);
  }

  @Post('schedules/asset/:assetId/pause')
  @RequirePermissions('billing.write')
  @ApiOperation({ summary: 'Pause billing schedule for an asset' })
  pauseSchedule(
    @Param('assetId') assetId: string,
    @Body() dto: PauseScheduleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.pauseSchedule(assetId, dto, user);
  }

  @Post('schedules/asset/:assetId/resume')
  @RequirePermissions('billing.write')
  @ApiOperation({ summary: 'Resume a paused billing schedule' })
  resumeSchedule(
    @Param('assetId') assetId: string,
    @Body() dto: ResumeScheduleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.resumeSchedule(assetId, dto, user);
  }

  @Post('schedules/asset/:assetId/cancel')
  @RequirePermissions('billing.write')
  @ApiOperation({ summary: 'Cancel billing schedule for an asset' })
  cancelSchedule(
    @Param('assetId') assetId: string,
    @Body() dto: CancelScheduleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.cancelSchedule(assetId, dto, user);
  }

  // ─── Invoice lines ─────────────────────────────────────────────────────────

  @Get('invoice-lines/pending')
  @RequirePermissions('billing.read')
  @ApiOperation({ summary: 'List all pending annual fee invoice lines' })
  pendingInvoiceLines() {
    return this.service.listPendingInvoiceLines();
  }
}
