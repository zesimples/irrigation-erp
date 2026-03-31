import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EquipmentSyncRunStatus, WorkOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AppLoggerService } from './app-logger.service';

interface SummaryBucket {
  count: number;
  sum: number;
}

@Injectable()
export class MetricsService {
  private readonly enabled: boolean;
  private readonly httpRequestsTotal = new Map<string, number>();
  private readonly httpRequestDurationMs = new Map<string, SummaryBucket>();
  private readonly authLoginAttemptsTotal = new Map<string, number>();
  private readonly passwordResetRequestsTotal = new Map<string, number>();
  private readonly passwordResetConfirmTotal = new Map<string, number>();
  private readonly twoFactorVerificationTotal = new Map<string, number>();
  private readonly emailDeliveryTotal = new Map<string, number>();
  private readonly rateLimiterStoreModeTotal = new Map<string, number>();
  private readonly equipmentProviderOutboundTotal = new Map<string, number>();
  private readonly equipmentProviderOutboundDurationMs = new Map<string, SummaryBucket>();
  private readonly equipmentProviderThroughputTotal = new Map<string, number>();
  private readonly equipmentSyncRunsTotal = new Map<string, number>();
  private readonly equipmentQuarantineTotal = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly logger: AppLoggerService,
  ) {
    this.enabled = this.configService.get<boolean>('ENABLE_METRICS', true);
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  observeHttpRequest(input: {
    method: string;
    route: string;
    statusCode: number;
    durationMs: number;
  }): void {
    if (!this.enabled) {
      return;
    }

    const labels = {
      method: input.method.toUpperCase(),
      route: this.normalizeRoute(input.route),
      status: String(input.statusCode),
    };

    this.increment(this.httpRequestsTotal, labels);
    this.observeSummary(this.httpRequestDurationMs, labels, input.durationMs);
  }

  incrementAuthLogin(result: 'success' | 'failure' | 'locked' | 'rate_limited' | 'two_factor_required'): void {
    if (!this.enabled) {
      return;
    }

    this.increment(this.authLoginAttemptsTotal, { result });
  }

  incrementPasswordResetRequest(result: 'issued' | 'ignored'): void {
    if (!this.enabled) {
      return;
    }

    this.increment(this.passwordResetRequestsTotal, { result });
  }

  incrementPasswordResetConfirm(result: 'success' | 'invalid' | 'expired'): void {
    if (!this.enabled) {
      return;
    }

    this.increment(this.passwordResetConfirmTotal, { result });
  }

  incrementTwoFactorVerification(result: 'success' | 'failure' | 'expired'): void {
    if (!this.enabled) {
      return;
    }

    this.increment(this.twoFactorVerificationTotal, { result });
  }

  incrementEmailDelivery(result: 'success' | 'failure'): void {
    if (!this.enabled) {
      return;
    }

    this.increment(this.emailDeliveryTotal, { result });
  }

  trackRateLimiterMode(mode: 'local' | 'redis'): void {
    if (!this.enabled) {
      return;
    }

    this.increment(this.rateLimiterStoreModeTotal, { mode });
  }

  observeEquipmentProviderOutbound(input: {
    providerKey: string;
    operation: string;
    statusCode: number;
    durationMs: number;
    retryAttempt: number;
    failedBeforeResponse?: boolean;
  }) {
    if (!this.enabled) {
      return;
    }

    const statusLabel = input.failedBeforeResponse ? 'NO_RESPONSE' : String(input.statusCode);
    const result = input.failedBeforeResponse || input.statusCode >= 400 ? 'failure' : 'success';

    const labels = {
      provider: input.providerKey,
      operation: input.operation,
      status: statusLabel,
      result,
      retry_attempt: String(input.retryAttempt),
    };

    this.increment(this.equipmentProviderOutboundTotal, labels);
    this.observeSummary(this.equipmentProviderOutboundDurationMs, labels, input.durationMs);
  }

  observeEquipmentProviderThroughput(
    providerKey: string,
    streamKind: string,
    recordsCount: number,
  ) {
    if (!this.enabled) {
      return;
    }

    this.incrementBy(
      this.equipmentProviderThroughputTotal,
      {
        provider: providerKey,
        stream: streamKind,
      },
      Math.max(0, recordsCount),
    );
  }

  incrementEquipmentSyncRun(
    providerKey: string,
    jobKind: string,
    status: EquipmentSyncRunStatus,
  ) {
    if (!this.enabled) {
      return;
    }

    this.increment(this.equipmentSyncRunsTotal, {
      provider: providerKey,
      job_kind: jobKind,
      status,
    });
  }

  incrementEquipmentQuarantine(providerKey: string, reasonCode: string) {
    if (!this.enabled) {
      return;
    }

    this.increment(this.equipmentQuarantineTotal, {
      provider: providerKey,
      reason_code: reasonCode,
    });
  }

  async renderPrometheus(): Promise<string> {
    if (!this.enabled) {
      return '# metrics disabled\n';
    }

    const lines: string[] = [];

    lines.push('# HELP http_requests_total Total HTTP requests handled by API');
    lines.push('# TYPE http_requests_total counter');
    this.renderCounter(lines, 'http_requests_total', this.httpRequestsTotal);

    lines.push(
      '# HELP http_request_duration_milliseconds Request duration summary in milliseconds',
    );
    lines.push('# TYPE http_request_duration_milliseconds summary');
    this.renderSummary(
      lines,
      'http_request_duration_milliseconds',
      this.httpRequestDurationMs,
    );

    lines.push('# HELP auth_login_attempts_total Authentication login outcomes');
    lines.push('# TYPE auth_login_attempts_total counter');
    this.renderCounter(lines, 'auth_login_attempts_total', this.authLoginAttemptsTotal);

    lines.push('# HELP auth_password_reset_requests_total Password reset request outcomes');
    lines.push('# TYPE auth_password_reset_requests_total counter');
    this.renderCounter(
      lines,
      'auth_password_reset_requests_total',
      this.passwordResetRequestsTotal,
    );

    lines.push('# HELP auth_password_reset_confirm_total Password reset confirmation outcomes');
    lines.push('# TYPE auth_password_reset_confirm_total counter');
    this.renderCounter(
      lines,
      'auth_password_reset_confirm_total',
      this.passwordResetConfirmTotal,
    );

    lines.push('# HELP auth_two_factor_verification_total Two-factor verification outcomes');
    lines.push('# TYPE auth_two_factor_verification_total counter');
    this.renderCounter(
      lines,
      'auth_two_factor_verification_total',
      this.twoFactorVerificationTotal,
    );

    lines.push('# HELP notifications_email_delivery_total Email delivery outcomes');
    lines.push('# TYPE notifications_email_delivery_total counter');
    this.renderCounter(
      lines,
      'notifications_email_delivery_total',
      this.emailDeliveryTotal,
    );

    lines.push('# HELP auth_rate_limiter_mode_total Rate limiter store usage mode');
    lines.push('# TYPE auth_rate_limiter_mode_total counter');
    this.renderCounter(
      lines,
      'auth_rate_limiter_mode_total',
      this.rateLimiterStoreModeTotal,
    );

    lines.push('# HELP equipment_provider_outbound_requests_total Outbound provider API requests');
    lines.push('# TYPE equipment_provider_outbound_requests_total counter');
    this.renderCounter(
      lines,
      'equipment_provider_outbound_requests_total',
      this.equipmentProviderOutboundTotal,
    );

    lines.push('# HELP equipment_provider_outbound_duration_ms Provider API request latency summary in ms');
    lines.push('# TYPE equipment_provider_outbound_duration_ms summary');
    this.renderSummary(
      lines,
      'equipment_provider_outbound_duration_ms',
      this.equipmentProviderOutboundDurationMs,
    );

    lines.push('# HELP equipment_provider_records_total Provider records received by stream');
    lines.push('# TYPE equipment_provider_records_total counter');
    this.renderCounter(lines, 'equipment_provider_records_total', this.equipmentProviderThroughputTotal);

    lines.push('# HELP equipment_sync_runs_total Equipment integration sync run outcomes');
    lines.push('# TYPE equipment_sync_runs_total counter');
    this.renderCounter(lines, 'equipment_sync_runs_total', this.equipmentSyncRunsTotal);

    lines.push('# HELP equipment_quarantine_total Quarantined records by provider and reason');
    lines.push('# TYPE equipment_quarantine_total counter');
    this.renderCounter(lines, 'equipment_quarantine_total', this.equipmentQuarantineTotal);

    lines.push('# HELP erp_active_customers Current number of active customers');
    lines.push('# TYPE erp_active_customers gauge');
    lines.push('# HELP erp_open_stock_alerts Current open stock alerts');
    lines.push('# TYPE erp_open_stock_alerts gauge');
    lines.push('# HELP erp_open_work_orders Current open/active work orders');
    lines.push('# TYPE erp_open_work_orders gauge');
    lines.push('# HELP equipment_sync_runs_pending Current number of running/retrying integration sync runs');
    lines.push('# TYPE equipment_sync_runs_pending gauge');

    try {
      const [activeCustomers, openAlerts, openWorkOrders, pendingSyncRuns] = await Promise.all([
        this.prisma.customer.count({ where: { status: 'ACTIVE' } }),
        this.prisma.stockAlert.count({ where: { status: 'OPEN' } }),
        this.prisma.workOrder.count({
          where: {
            status: {
              in: [
                WorkOrderStatus.OPEN,
                WorkOrderStatus.ASSIGNED,
                WorkOrderStatus.IN_PROGRESS,
              ],
            },
          },
        }),
        this.prisma.equipmentSyncRun.count({
          where: {
            status: {
              in: [EquipmentSyncRunStatus.RUNNING, EquipmentSyncRunStatus.RETRYING],
            },
          },
        }),
      ]);

      lines.push(`erp_active_customers ${activeCustomers}`);
      lines.push(`erp_open_stock_alerts ${openAlerts}`);
      lines.push(`erp_open_work_orders ${openWorkOrders}`);
      lines.push(`equipment_sync_runs_pending ${pendingSyncRuns}`);
    } catch (error) {
      this.logger.error(
        'Failed to query business metrics gauges',
        error instanceof Error ? error.stack : undefined,
        MetricsService.name,
      );
      lines.push('erp_active_customers -1');
      lines.push('erp_open_stock_alerts -1');
      lines.push('erp_open_work_orders -1');
      lines.push('equipment_sync_runs_pending -1');
    }

    lines.push('');
    return lines.join('\n');
  }

  private renderCounter(
    lines: string[],
    metricName: string,
    metric: Map<string, number>,
  ) {
    if (metric.size === 0) {
      lines.push(`${metricName} 0`);
      return;
    }

    for (const [serializedLabels, value] of metric.entries()) {
      const labels = serializedLabels ? `{${serializedLabels}}` : '';
      lines.push(`${metricName}${labels} ${value}`);
    }
  }

  private renderSummary(
    lines: string[],
    metricName: string,
    metric: Map<string, SummaryBucket>,
  ) {
    if (metric.size === 0) {
      lines.push(`${metricName}_count 0`);
      lines.push(`${metricName}_sum 0`);
      return;
    }

    for (const [serializedLabels, bucket] of metric.entries()) {
      const labels = serializedLabels ? `{${serializedLabels}}` : '';
      lines.push(`${metricName}_count${labels} ${bucket.count}`);
      lines.push(`${metricName}_sum${labels} ${bucket.sum.toFixed(3)}`);
    }
  }

  private increment(metric: Map<string, number>, labels: Record<string, string>) {
    this.incrementBy(metric, labels, 1);
  }

  private incrementBy(metric: Map<string, number>, labels: Record<string, string>, by: number) {
    const key = this.serializeLabels(labels);
    const previous = metric.get(key) ?? 0;
    metric.set(key, previous + by);
  }

  private observeSummary(
    metric: Map<string, SummaryBucket>,
    labels: Record<string, string>,
    value: number,
  ) {
    const key = this.serializeLabels(labels);
    const previous = metric.get(key) ?? { count: 0, sum: 0 };
    previous.count += 1;
    previous.sum += value;
    metric.set(key, previous);
  }

  private serializeLabels(labels: Record<string, string>) {
    return Object.entries(labels)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, value]) => `${key}="${this.escapeLabelValue(value)}"`)
      .join(',');
  }

  private escapeLabelValue(input: string) {
    return input.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
  }

  private normalizeRoute(path: string): string {
    return path
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, ':uuid')
      .replace(/\b\d+\b/g, ':id');
  }
}
