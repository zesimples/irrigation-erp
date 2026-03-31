"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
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
    <div className="page-grid">
      <ModuleHeader
        title={t("telemetry.title")}
        subtitle={t("telemetry.subtitle")}
        actions={
          <button type="button" className="button ghost" onClick={() => void load()}>
            {t("app.refresh")}
          </button>
        }
      />

      <section className="kpi-grid">
        <article className="card kpi-card">
          <span>{t("telemetry.activeProvider", undefined, "Active Provider")}</span>
          <strong>{status.activeProviderKey}</strong>
        </article>
        <article className="card kpi-card">
          <span>{t("telemetry.syncSchedule", undefined, "Sync Schedule")}</span>
          <strong>
            {t("telemetry.everySeconds", { value: status.syncIntervalSeconds }, `${status.syncIntervalSeconds}s`)}
          </strong>
        </article>
        <article className="card kpi-card">
          <span>{t("telemetry.unresolvedQuarantine", undefined, "Unresolved Quarantine")}</span>
          <strong>{quality.unresolvedCount}</strong>
        </article>
        <article className="card kpi-card">
          <span>{t("telemetry.recentQualityEvents24h", undefined, "Recent Quality Events (24h)")}</span>
          <strong>{quality.recentCount}</strong>
        </article>
      </section>

      <section className="card">
        <div className="card-header">
          <h2>{t("telemetry.providerHealth", undefined, "Provider Health")}</h2>
          <span>{t("telemetry.providersCount", { count: status.providers.length }, `${status.providers.length} provider(s)`)}</span>
        </div>
        <ul className="list-stack">
          {status.providers.map((provider) => (
            <li key={provider.key}>
              <div>
                <strong>
                  {provider.key}
                  {provider.active ? ` (${t("telemetry.active", undefined, "active")})` : ""}
                </strong>
                <div className="muted">
                  {provider.kind} · {provider.adapterClass}
                </div>
                <div className="muted">
                  {t("telemetry.latency", undefined, "latency")} {provider.health.latencyMs}ms · {t("telemetry.checked", undefined, "checked")} {new Date(provider.health.checkedAt).toLocaleString()}
                </div>
                {provider.health.detail ? <div className="muted">{provider.health.detail}</div> : null}
              </div>
              <StatusBadge status={provider.health.ok ? "HEALTHY" : "CRITICAL"} />
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <div className="card-header">
          <h2>{t("telemetry.manualSync", undefined, "Manual Sync")}</h2>
          <span>
            {status.syncEnabled
              ? t("telemetry.schedulerEnabled", undefined, "scheduler enabled")
              : t("telemetry.schedulerDisabled", undefined, "scheduler disabled")}
          </span>
        </div>

        {hasPermission("telemetry.write") ? (
          <div className="row-actions">
            {(["FULL", "DEVICES", "TELEMETRY", "METADATA"] as const).map((jobKind) => (
              <button
                key={jobKind}
                type="button"
                className="button"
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
              </button>
            ))}
          </div>
        ) : (
          <p className="muted">
            {t("telemetry.readOnly", undefined, "You have read-only access to telemetry integration.")}
          </p>
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <h2>{t("telemetry.syncRuns", undefined, "Sync Runs")}</h2>
          <span>{t("telemetry.recentCount", { count: runs.length }, `${runs.length} recent`)}</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("telemetry.started", undefined, "Started")}</th>
                <th>{t("telemetry.provider", undefined, "Provider")}</th>
                <th>{t("telemetry.job", undefined, "Job")}</th>
                <th>{t("dashboard.status", undefined, "Status")}</th>
                <th>{t("telemetry.attempt", undefined, "Attempt")}</th>
                <th>{t("telemetry.stats", undefined, "Stats")}</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id}>
                  <td>{new Date(run.startedAt).toLocaleString()}</td>
                  <td>{run.providerKey}</td>
                  <td>
                    {run.jobKind} · {run.triggerType}
                  </td>
                  <td>
                    <StatusBadge status={run.status} />
                  </td>
                  <td>
                    {run.attempt}/{run.maxAttempts}
                  </td>
                  <td>
                    <div className="muted">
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
                  </td>
                </tr>
              ))}
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    {t("telemetry.noSyncRuns", undefined, "No sync runs recorded yet.")}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="two-col-grid">
        <article className="card">
          <div className="card-header">
            <h2>{t("telemetry.checkpoints", undefined, "Checkpoints")}</h2>
          </div>
          <ul className="list-stack">
            {status.checkpoints.map((checkpoint) => (
              <li key={checkpoint.id}>
                <div>
                  <strong>{checkpoint.streamKind}</strong>
                  <div className="muted">{t("telemetry.cursor", undefined, "cursor")}: {checkpoint.cursor ?? t("telemetry.none", undefined, "(none)")}</div>
                  <div className="muted">
                    {t("telemetry.synced", undefined, "synced")}: {checkpoint.lastSyncedAt ? new Date(checkpoint.lastSyncedAt).toLocaleString() : t("telemetry.never", undefined, "never")}
                  </div>
                </div>
              </li>
            ))}
            {status.checkpoints.length === 0 ? <li className="muted">{t("telemetry.noCheckpoints", undefined, "No checkpoints yet.")}</li> : null}
          </ul>
        </article>

        <article className="card">
          <div className="card-header">
            <h2>{t("telemetry.qualityByReason24h", undefined, "Quality by Reason (24h)")}</h2>
          </div>
          <ul className="list-stack">
            {quality.byReason.map((reason) => (
              <li key={reason.reasonCode}>
                <span>{reason.reasonCode}</span>
                <strong>{reason.count}</strong>
              </li>
            ))}
            {quality.byReason.length === 0 ? <li className="muted">{t("telemetry.noQualityIssues24h", undefined, "No quality issues in last 24h.")}</li> : null}
            <li>
              <span>{t("telemetry.duplicateConflicts24h", undefined, "Duplicate conflicts (24h)")}</span>
              <strong>{quality.duplicateConflictsLast24h}</strong>
            </li>
          </ul>
        </article>
      </section>

      <section className="card">
        <div className="card-header">
          <h2>{t("telemetry.quarantineReview", undefined, "Quarantine Review")}</h2>
          <span>{t("telemetry.unresolvedCount", { count: quarantine.length }, `${quarantine.length} unresolved`)}</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("crm.clients.created", undefined, "Created")}</th>
                <th>{t("telemetry.provider", undefined, "Provider")}</th>
                <th>{t("telemetry.reason", undefined, "Reason")}</th>
                <th>{t("telemetry.details", undefined, "Details")}</th>
                <th>{t("dashboard.action", undefined, "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {quarantine.map((record) => (
                <tr key={record.id}>
                  <td>{new Date(record.createdAt).toLocaleString()}</td>
                  <td>{record.providerKey}</td>
                  <td>
                    <strong>{record.reasonCode}</strong>
                    <div className="muted">{record.streamKind}</div>
                  </td>
                  <td>
                    <div>{record.reasonMessage}</div>
                    {record.dedupeKey ? <div className="muted">{record.dedupeKey}</div> : null}
                  </td>
                  <td>
                    {hasPermission("telemetry.write") ? (
                      <button
                        type="button"
                        className="button small"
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
                      </button>
                    ) : (
                      <span>{t("app.notAvailable")}</span>
                    )}
                  </td>
                </tr>
              ))}
              {quarantine.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-empty">
                    {t("telemetry.noUnresolvedQuarantine", undefined, "No unresolved quarantine items.")}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
