"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api-client";
import {
  EquipmentDataQuarantineRecord,
  EquipmentSyncRun,
  TelemetryIntegrationQualityMetrics,
  TelemetryIntegrationStatus,
} from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";

const DEFAULT_STATUS: TelemetryIntegrationStatus = {
  activeProviderKey: "mock-local",
  syncEnabled: false,
  syncIntervalSeconds: 300,
  maxPageSize: 200,
  maxPagesPerRun: 25,
  retryBackoffMs: 30000,
  providers: [],
  latestRuns: [],
  checkpoints: [],
  quality: {
    unresolvedCount: 0,
    recentCount: 0,
    duplicateConflictsLast24h: 0,
    byReason: [],
    byProvider: [],
  },
};

export default function TelemetryIntegrationPage() {
  const [status, setStatus] = useState<TelemetryIntegrationStatus>(DEFAULT_STATUS);
  const [runs, setRuns] = useState<EquipmentSyncRun[]>([]);
  const [quarantine, setQuarantine] = useState<EquipmentDataQuarantineRecord[]>([]);
  const [quality, setQuality] = useState<TelemetryIntegrationQualityMetrics>(DEFAULT_STATUS.quality);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState<string | null>(null);
  const [resolveBusy, setResolveBusy] = useState<string | null>(null);
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const safe = async <T,>(factory: () => Promise<T>, fallback: T) => {
      try {
        return await factory();
      } catch {
        return fallback;
      }
    };

    try {
      const [integrationStatus, syncRuns, quarantineRecords, qualityMetrics] = await Promise.all([
        safe(() => api.getTelemetryIntegrationStatus(), DEFAULT_STATUS),
        safe(() => api.listTelemetrySyncRuns({ limit: 50 }), []),
        safe(() => api.listTelemetryQuarantine({ unresolvedOnly: "true", limit: 50 }), []),
        safe(() => api.getTelemetryQuality(), DEFAULT_STATUS.quality),
      ]);

      setStatus(integrationStatus);
      setRuns(syncRuns);
      setQuarantine(quarantineRecords);
      setQuality(qualityMetrics);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("telemetry.error.load", undefined, "Failed to load telemetry integration data"),
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeProvider = useMemo(
    () => status.providers.find((provider) => provider.active),
    [status.providers],
  );

  if (loading) {
    return <LoadingState label={t("telemetry.loading", undefined, "Loading integration status…")} />;
  }

  if (error) {
    return <ErrorState error={error} onRetry={() => void load()} />;
  }

  return (
    <div className="space-y-6">
      <ModuleHeader
        title={t("telemetry.title")}
        subtitle={t("telemetry.subtitle")}
        actions={
          <Button variant="ghost" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            {t("app.refresh")}
          </Button>
        }
      />

      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4 space-y-1">
            <span className="text-muted-foreground text-sm">{t("telemetry.activeProvider", undefined, "Active Provider")}</span>
            <strong className="block">{status.activeProviderKey}</strong>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <span className="text-muted-foreground text-sm">{t("telemetry.syncSchedule", undefined, "Sync Schedule")}</span>
            <strong className="block">
              {t("telemetry.everySeconds", { value: status.syncIntervalSeconds }, `${status.syncIntervalSeconds}s`)}
            </strong>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <span className="text-muted-foreground text-sm">{t("telemetry.unresolvedQuarantine", undefined, "Unresolved Quarantine")}</span>
            <strong className="block">{quality.unresolvedCount}</strong>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <span className="text-muted-foreground text-sm">{t("telemetry.recentQualityEvents24h", undefined, "Recent Quality Events (24h)")}</span>
            <strong className="block">{quality.recentCount}</strong>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t("telemetry.providerHealth", undefined, "Provider Health")}</CardTitle>
            <span>{t("telemetry.providersCount", { count: status.providers.length }, `${status.providers.length} provider(s)`)}</span>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <ul className="space-y-2">
            {status.providers.map((provider) => (
              <li key={provider.key}>
                <div>
                  <strong>
                    {provider.key}
                    {provider.active ? ` (${t("telemetry.active", undefined, "active")})` : ""}
                  </strong>
                  <div className="text-muted-foreground text-sm">
                    {provider.kind} · {provider.adapterClass}
                  </div>
                  <div className="text-muted-foreground text-sm">
                    {t("telemetry.latency", undefined, "latency")} {provider.health.latencyMs}ms · {t("telemetry.checked", undefined, "checked")} {new Date(provider.health.checkedAt).toLocaleString()}
                  </div>
                  {provider.health.detail ? <div className="text-muted-foreground text-sm">{provider.health.detail}</div> : null}
                </div>
                <StatusBadge status={provider.health.ok ? "HEALTHY" : "CRITICAL"} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t("telemetry.manualSync", undefined, "Manual Sync")}</CardTitle>
            <span>
              {status.syncEnabled
                ? t("telemetry.schedulerEnabled", undefined, "scheduler enabled")
                : t("telemetry.schedulerDisabled", undefined, "scheduler disabled")}
            </span>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          {hasPermission("telemetry.write") ? (
            <div className="flex items-center gap-2">
              {(["FULL", "DEVICES", "TELEMETRY", "METADATA"] as const).map((jobKind) => (
                <Button
                  key={jobKind}
                  variant="outline"
                  disabled={Boolean(syncBusy)}
                  onClick={async () => {
                    setSyncBusy(jobKind);
                    try {
                      await api.triggerTelemetrySync({
                        providerKey: activeProvider?.key ?? status.activeProviderKey,
                        jobKind,
                      });
                      await load();
                    } finally {
                      setSyncBusy(null);
                    }
                  }}
                >
                  {syncBusy === jobKind
                    ? t("telemetry.runningJob", { jobKind }, `Running ${jobKind}…`)
                    : t("telemetry.runJob", { jobKind }, `Run ${jobKind}`)}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              {t("telemetry.readOnly", undefined, "You have read-only access to telemetry integration.")}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t("telemetry.syncRuns", undefined, "Sync Runs")}</CardTitle>
            <span>{t("telemetry.recentCount", { count: runs.length }, `${runs.length} recent`)}</span>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("telemetry.started", undefined, "Started")}</TableHead>
                <TableHead>{t("telemetry.provider", undefined, "Provider")}</TableHead>
                <TableHead>{t("telemetry.job", undefined, "Job")}</TableHead>
                <TableHead>{t("dashboard.status", undefined, "Status")}</TableHead>
                <TableHead>{t("telemetry.attempt", undefined, "Attempt")}</TableHead>
                <TableHead>{t("telemetry.stats", undefined, "Stats")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((run) => (
                <TableRow key={run.id}>
                  <TableCell>{new Date(run.startedAt).toLocaleString()}</TableCell>
                  <TableCell>{run.providerKey}</TableCell>
                  <TableCell>
                    {run.jobKind} · {run.triggerType}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={run.status} />
                  </TableCell>
                  <TableCell>
                    {run.attempt}/{run.maxAttempts}
                  </TableCell>
                  <TableCell>
                    <div className="text-muted-foreground text-sm">
                      {run.status === "FAILED"
                        ? (run.errorTrace?.message as string | undefined) ??
                          t("telemetry.failed", undefined, "failed")
                        : t(
                            "telemetry.recordsReceived",
                            {
                              value:
                                (run.stats?.totals as { recordsReceived?: number } | undefined)
                                  ?.recordsReceived ?? 0,
                            },
                            `records=${
                              (run.stats?.totals as { recordsReceived?: number } | undefined)
                                ?.recordsReceived ?? 0
                            }`,
                          )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {runs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {t("telemetry.noSyncRuns", undefined, "No sync runs recorded yet.")}
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{t("telemetry.checkpoints", undefined, "Checkpoints")}</CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <ul className="space-y-2">
              {status.checkpoints.map((checkpoint) => (
                <li key={checkpoint.id}>
                  <div>
                    <strong>{checkpoint.streamKind}</strong>
                    <div className="text-muted-foreground text-sm">{t("telemetry.cursor", undefined, "cursor")}: {checkpoint.cursor ?? t("telemetry.none", undefined, "(none)")}</div>
                    <div className="text-muted-foreground text-sm">
                      {t("telemetry.synced", undefined, "synced")}: {checkpoint.lastSyncedAt ? new Date(checkpoint.lastSyncedAt).toLocaleString() : t("telemetry.never", undefined, "never")}
                    </div>
                  </div>
                </li>
              ))}
              {status.checkpoints.length === 0 ? <li className="text-muted-foreground text-sm">{t("telemetry.noCheckpoints", undefined, "No checkpoints yet.")}</li> : null}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("telemetry.qualityByReason24h", undefined, "Quality by Reason (24h)")}</CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <ul className="space-y-2">
              {quality.byReason.map((reason) => (
                <li key={reason.reasonCode} className="flex items-center justify-between">
                  <span>{reason.reasonCode}</span>
                  <strong>{reason.count}</strong>
                </li>
              ))}
              {quality.byReason.length === 0 ? <li className="text-muted-foreground text-sm">{t("telemetry.noQualityIssues24h", undefined, "No quality issues in last 24h.")}</li> : null}
              <li className="flex items-center justify-between">
                <span>{t("telemetry.duplicateConflicts24h", undefined, "Duplicate conflicts (24h)")}</span>
                <strong>{quality.duplicateConflictsLast24h}</strong>
              </li>
            </ul>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t("telemetry.quarantineReview", undefined, "Quarantine Review")}</CardTitle>
            <span>{t("telemetry.unresolvedCount", { count: quarantine.length }, `${quarantine.length} unresolved`)}</span>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("crm.clients.created", undefined, "Created")}</TableHead>
                <TableHead>{t("telemetry.provider", undefined, "Provider")}</TableHead>
                <TableHead>{t("telemetry.reason", undefined, "Reason")}</TableHead>
                <TableHead>{t("telemetry.details", undefined, "Details")}</TableHead>
                <TableHead>{t("dashboard.action", undefined, "Action")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quarantine.map((record) => (
                <TableRow key={record.id}>
                  <TableCell>{new Date(record.createdAt).toLocaleString()}</TableCell>
                  <TableCell>{record.providerKey}</TableCell>
                  <TableCell>
                    <strong>{record.reasonCode}</strong>
                    <div className="text-muted-foreground text-sm">{record.streamKind}</div>
                  </TableCell>
                  <TableCell>
                    <div>{record.reasonMessage}</div>
                    {record.dedupeKey ? <div className="text-muted-foreground text-sm">{record.dedupeKey}</div> : null}
                  </TableCell>
                  <TableCell>
                    {hasPermission("telemetry.write") ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={resolveBusy === record.id}
                        onClick={async () => {
                          setResolveBusy(record.id);
                          try {
                            await api.resolveTelemetryQuarantine(
                              record.id,
                              t("telemetry.reviewedFromUi", undefined, "Reviewed from UI"),
                            );
                            await load();
                          } finally {
                            setResolveBusy(null);
                          }
                        }}
                      >
                        {resolveBusy === record.id
                          ? t("telemetry.resolving", undefined, "Resolving…")
                          : t("telemetry.resolve", undefined, "Resolve")}
                      </Button>
                    ) : (
                      <span>{t("app.notAvailable")}</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {quarantine.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    {t("telemetry.noUnresolvedQuarantine", undefined, "No unresolved quarantine items.")}
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
