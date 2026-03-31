import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TelemetryAlertStatus } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { IngestTelemetryDto } from './dto/ingest-telemetry.dto';
import { ListTelemetryQuarantineDto } from './dto/list-telemetry-quarantine.dto';
import { ListTelemetrySyncRunsDto } from './dto/list-telemetry-sync-runs.dto';
import { ResolveTelemetryQuarantineDto } from './dto/resolve-telemetry-quarantine.dto';
import { TriggerTelemetrySyncDto } from './dto/trigger-telemetry-sync.dto';
import { UpsertRetentionPolicyDto } from './dto/upsert-retention-policy.dto';
import { UpsertTelemetryAlertRuleDto } from './dto/upsert-telemetry-alert-rule.dto';
import { TelemetryService } from './telemetry.service';
import { TelemetryQualityService } from './integration/telemetry-quality.service';
import { TelemetrySyncService } from './integration/telemetry-sync.service';

@ApiTags('Telemetry')
@ApiBearerAuth('access-token')
@Controller('telemetry')
export class TelemetryController {
  constructor(
    private readonly telemetryService: TelemetryService,
    private readonly telemetrySyncService: TelemetrySyncService,
    private readonly telemetryQualityService: TelemetryQualityService,
  ) {}

  @Get('providers')
  @RequirePermissions('telemetry.read')
  listProviders() {
    return this.telemetryService.listProviders();
  }

  @Post('ingest')
  @RequirePermissions('telemetry.write')
  ingest(@Body() dto: IngestTelemetryDto, @CurrentUser() user: AuthUser) {
    return this.telemetrySyncService.triggerSync({
      providerKey: dto.providerKey,
      requestedById: user.id,
    });
  }

  @Get('integration/status')
  @RequirePermissions('telemetry.read')
  integrationStatus() {
    return this.telemetrySyncService.getStatus();
  }

  @Post('integration/sync')
  @RequirePermissions('telemetry.write')
  triggerIntegrationSync(
    @Body() dto: TriggerTelemetrySyncDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.telemetrySyncService.triggerSync({
      providerKey: dto.providerKey,
      requestedById: user.id,
      jobKind: dto.jobKind,
      maxAttempts: dto.maxAttempts,
    });
  }

  @Get('integration/runs')
  @RequirePermissions('telemetry.read')
  listIntegrationRuns(@Query() query: ListTelemetrySyncRunsDto) {
    return this.telemetrySyncService.listRuns(query.limit ?? 50, query.status);
  }

  @Get('integration/runs/:runId')
  @RequirePermissions('telemetry.read')
  getIntegrationRun(@Param('runId') runId: string) {
    return this.telemetrySyncService.getRun(runId);
  }

  @Get('integration/quarantine')
  @RequirePermissions('telemetry.read')
  listQuarantine(@Query() query: ListTelemetryQuarantineDto) {
    return this.telemetryQualityService.listQuarantine({
      providerKey: query.providerKey,
      unresolvedOnly: query.unresolvedOnly !== 'false',
      limit: query.limit ?? 50,
    });
  }

  @Post('integration/quarantine/:recordId/resolve')
  @RequirePermissions('telemetry.write')
  resolveQuarantine(
    @Param('recordId') recordId: string,
    @Body() dto: ResolveTelemetryQuarantineDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.telemetryQualityService.resolveQuarantine(recordId, user.id, dto.resolutionNotes);
  }

  @Get('integration/quality')
  @RequirePermissions('telemetry.read')
  integrationQuality(@Query('providerKey') providerKey?: string) {
    return this.telemetryQualityService.getQualityMetrics(providerKey);
  }

  @Get('devices/health')
  @RequirePermissions('telemetry.read')
  listDeviceHealth() {
    return this.telemetryService.listDeviceHealth();
  }

  @Get('alerts/rules')
  @RequirePermissions('telemetry.read')
  listAlertRules() {
    return this.telemetryService.listAlertRules();
  }

  @Post('alerts/rules')
  @RequirePermissions('telemetry.write')
  upsertAlertRule(
    @Body() dto: UpsertTelemetryAlertRuleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.telemetryService.upsertAlertRule(dto, user.id);
  }

  @Get('alerts/events')
  @RequirePermissions('telemetry.read')
  listAlertEvents(@Query('status') status?: TelemetryAlertStatus) {
    return this.telemetryService.listAlertEvents(status);
  }

  @Post('alerts/evaluate')
  @RequirePermissions('telemetry.write')
  evaluateRules(@CurrentUser() user: AuthUser) {
    return this.telemetryService.evaluateRulesAndCreateWorkOrders(user.id);
  }

  @Post('retention/policies')
  @RequirePermissions('telemetry.write')
  upsertRetentionPolicy(
    @Body() dto: UpsertRetentionPolicyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.telemetryService.upsertRetentionPolicy(dto, user.id);
  }

  @Post('retention/apply')
  @RequirePermissions('telemetry.write')
  applyRetention(@CurrentUser() user: AuthUser) {
    return this.telemetryService.applyRetentionPolicies(user.id);
  }

}
