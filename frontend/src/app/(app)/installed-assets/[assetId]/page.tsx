"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { ActivityWidget } from "@/components/engagement/activity-widget";
import { TimelinePanel } from "@/components/engagement/timeline-panel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api-client";
import { InstalledAsset } from "@/lib/types";
import { toDate, toDateTime } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";

export default function InstalledAssetDetailPage() {
  const params = useParams<{ assetId: string }>();
  const assetId = params.assetId;

  const [asset, setAsset] = useState<InstalledAsset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingTwin, setSavingTwin] = useState(false);
  const [savingCalibration, setSavingCalibration] = useState(false);
  const [digitalTwinForm, setDigitalTwinForm] = useState({
    firmwareVersion: "",
    installationDepthCm: "",
    irrigationZone: "",
    cropContext: "",
    soilContext: "",
    calibrationIntervalDays: "",
  });
  const [calibrationForm, setCalibrationForm] = useState({
    calibratedAt: "",
    calibrationType: "",
    notes: "",
  });
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getInstalledAsset(assetId);
      setAsset(response);
      setDigitalTwinForm({
        firmwareVersion: response.firmwareVersion ?? "",
        installationDepthCm:
          response.installationDepthCm !== undefined && response.installationDepthCm !== null
            ? String(response.installationDepthCm)
            : "",
        irrigationZone: response.irrigationZone ?? "",
        cropContext: response.cropContext ?? "",
        soilContext: response.soilContext ?? "",
        calibrationIntervalDays:
          response.calibrationIntervalDays !== undefined && response.calibrationIntervalDays !== null
            ? String(response.calibrationIntervalDays)
            : "",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("assets.detail.error.load", undefined, "Failed to load asset detail"),
      );
    } finally {
      setLoading(false);
    }
  }, [assetId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <LoadingState label={t("assets.detail.loading", undefined, "Loading asset timeline…")} />;
  }

  if (error) return <ErrorState error={error} onRetry={() => void load()} />;
  if (!asset) return <ErrorState error={t("assets.detail.notFound", undefined, "Asset not found")} />;

  return (
    <PermissionGate permission="installed_assets.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("assets.detail.title", { tag: asset.assetTag }, `Asset ${asset.assetTag}`)}
          subtitle={`${asset.product?.name || asset.productId} · ${asset.customer?.legalName || asset.customerId}`}
          actions={
            <Button variant="ghost" asChild>
              <Link href="/installed-assets">
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t("assets.detail.backToAssets", undefined, "Back to assets")}
              </Link>
            </Button>
          }
        />

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("assets.detail.assetDetails", undefined, "Asset details")}</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <ul className="space-y-2">
                <li className="flex items-center justify-between">
                  <span>{t("dashboard.status", undefined, "Status")}</span>
                  <StatusBadge status={asset.status} />
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("assets.installed", undefined, "Installed")}</span>
                  <strong>{toDate(asset.installedAt)}</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("assets.detail.warrantyUntil", undefined, "Warranty until")}</span>
                  <strong>{toDate(asset.warrantyUntil)}</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("assets.detail.serialNumber", undefined, "Serial number")}</span>
                  <strong>{asset.serialUnit?.serialNumber || t("app.notAvailable")}</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("assets.detail.site", undefined, "Site")}</span>
                  <strong>{asset.site?.siteName || asset.siteId || t("app.notAvailable")}</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("assets.detail.firmware", undefined, "Firmware")}</span>
                  <strong>{asset.firmwareVersion || t("app.notAvailable")}</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("assets.detail.depthZone", undefined, "Depth / zone")}</span>
                  <strong>
                    {asset.installationDepthCm ? `${asset.installationDepthCm} cm` : t("app.notAvailable")} · {asset.irrigationZone || t("app.notAvailable")}
                  </strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("assets.detail.telemetryHealth", undefined, "Telemetry health")}</span>
                  <strong>{asset.telemetryDevice?.healthStatus || t("assets.detail.notLinked", undefined, "Not linked")}</strong>
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("assets.detail.relatedReferences", undefined, "Related references")}</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <ul className="space-y-2">
                <li>{t("assets.detail.installationWorkOrder", undefined, "Installation work order")}: {asset.installationWorkOrderId || t("app.notAvailable")}</li>
                <li>{t("assets.detail.salesOrderItem", undefined, "Sales order item")}: {asset.salesOrderItemId || t("app.notAvailable")}</li>
              </ul>
            </CardContent>
          </Card>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("assets.detail.digitalTwin", undefined, "Digital twin")}</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <ul className="space-y-2">
                <li>{t("assets.detail.cropContext", undefined, "Crop context")}: {asset.cropContext || t("app.notAvailable")}</li>
                <li>{t("assets.detail.soilContext", undefined, "Soil context")}: {asset.soilContext || t("app.notAvailable")}</li>
                <li>{t("assets.detail.calibrationInterval", undefined, "Calibration interval")}: {asset.calibrationIntervalDays || t("app.notAvailable")} {t("assets.detail.days", undefined, "days")}</li>
                <li>{t("assets.detail.lastCalibration", undefined, "Last calibration")}: {toDate(asset.lastCalibrationAt) || t("app.notAvailable")}</li>
              </ul>

              {hasPermission("installed_assets.write") ? (
                <form
                  className="space-y-4 mt-4"
                  onSubmit={async (event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    setSavingTwin(true);
                    try {
                      await api.updateAssetDigitalTwin(asset.id, {
                        firmwareVersion: digitalTwinForm.firmwareVersion || undefined,
                        installationDepthCm: digitalTwinForm.installationDepthCm
                          ? Number(digitalTwinForm.installationDepthCm)
                          : undefined,
                        irrigationZone: digitalTwinForm.irrigationZone || undefined,
                        cropContext: digitalTwinForm.cropContext || undefined,
                        soilContext: digitalTwinForm.soilContext || undefined,
                        calibrationIntervalDays: digitalTwinForm.calibrationIntervalDays
                          ? Number(digitalTwinForm.calibrationIntervalDays)
                          : undefined,
                      });
                      await load();
                    } finally {
                      setSavingTwin(false);
                    }
                  }}
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="space-y-1">
                      <span className="text-sm font-medium">{t("assets.detail.firmware", undefined, "Firmware")}</span>
                      <Input
                        value={digitalTwinForm.firmwareVersion}
                        onChange={(event) =>
                          setDigitalTwinForm((prev) => ({ ...prev, firmwareVersion: event.target.value }))
                        }
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-sm font-medium">{t("assets.detail.installationDepthCm", undefined, "Installation depth (cm)")}</span>
                      <Input
                        value={digitalTwinForm.installationDepthCm}
                        onChange={(event) =>
                          setDigitalTwinForm((prev) => ({
                            ...prev,
                            installationDepthCm: event.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="space-y-1">
                      <span className="text-sm font-medium">{t("assets.detail.irrigationZone", undefined, "Irrigation zone")}</span>
                      <Input
                        value={digitalTwinForm.irrigationZone}
                        onChange={(event) =>
                          setDigitalTwinForm((prev) => ({ ...prev, irrigationZone: event.target.value }))
                        }
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-sm font-medium">{t("assets.detail.calibrationIntervalDays", undefined, "Calibration interval (days)")}</span>
                      <Input
                        value={digitalTwinForm.calibrationIntervalDays}
                        onChange={(event) =>
                          setDigitalTwinForm((prev) => ({
                            ...prev,
                            calibrationIntervalDays: event.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("assets.detail.cropContext", undefined, "Crop context")}</span>
                    <Input
                      value={digitalTwinForm.cropContext}
                      onChange={(event) =>
                        setDigitalTwinForm((prev) => ({ ...prev, cropContext: event.target.value }))
                      }
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("assets.detail.soilContext", undefined, "Soil context")}</span>
                    <Input
                      value={digitalTwinForm.soilContext}
                      onChange={(event) =>
                        setDigitalTwinForm((prev) => ({ ...prev, soilContext: event.target.value }))
                      }
                    />
                  </label>
                  <Button variant="outline" type="submit" disabled={savingTwin}>
                    {savingTwin
                      ? t("app.saving")
                      : t("assets.detail.saveDigitalTwin", undefined, "Save digital twin")}
                  </Button>
                </form>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{t("assets.detail.calibrationHistory", undefined, "Calibration history")}</CardTitle>
                <span>{asset.calibrationHistory?.length ?? 0}</span>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              <ul className="space-y-2">
                {(asset.calibrationHistory ?? []).map((event) => (
                  <li key={event.id}>
                    <strong>{event.calibrationType || t("assets.detail.calibration", undefined, "Calibration")}</strong>
                    <div className="text-muted-foreground text-sm">{toDateTime(event.calibratedAt)}</div>
                    <div>{event.notes || t("assets.detail.noNote", undefined, "No note")}</div>
                  </li>
                ))}
                {(asset.calibrationHistory?.length ?? 0) === 0 ? (
                  <li className="text-muted-foreground text-sm">{t("assets.detail.noCalibrationEvents", undefined, "No calibration events recorded.")}</li>
                ) : null}
              </ul>

              {hasPermission("installed_assets.write") ? (
                <form
                  className="space-y-4 mt-4"
                  onSubmit={async (event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    setSavingCalibration(true);
                    try {
                      await api.addAssetCalibration(asset.id, {
                        calibratedAt: calibrationForm.calibratedAt,
                        calibrationType: calibrationForm.calibrationType || undefined,
                        notes: calibrationForm.notes || undefined,
                      });
                      setCalibrationForm({ calibratedAt: "", calibrationType: "", notes: "" });
                      await load();
                    } finally {
                      setSavingCalibration(false);
                    }
                  }}
                >
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("assets.detail.calibrationDate", undefined, "Calibration date")}</span>
                    <Input
                      type="datetime-local"
                      value={calibrationForm.calibratedAt}
                      onChange={(event) =>
                        setCalibrationForm((prev) => ({ ...prev, calibratedAt: event.target.value }))
                      }
                      required
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("assets.detail.type", undefined, "Type")}</span>
                    <Input
                      value={calibrationForm.calibrationType}
                      onChange={(event) =>
                        setCalibrationForm((prev) => ({ ...prev, calibrationType: event.target.value }))
                      }
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("crm.clients.notes", undefined, "Notes")}</span>
                    <Textarea
                      rows={2}
                      value={calibrationForm.notes}
                      onChange={(event) =>
                        setCalibrationForm((prev) => ({ ...prev, notes: event.target.value }))
                      }
                    />
                  </label>
                  <Button variant="outline" type="submit" disabled={savingCalibration}>
                    {savingCalibration
                      ? t("app.saving")
                      : t("assets.detail.addCalibration", undefined, "Add calibration")}
                  </Button>
                </form>
              ) : null}
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("timeline.timeline")}</CardTitle>
              <span>{t("timeline.eventsCount", { count: asset.historyEvents.length })}</span>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <ol className="timeline">
              {asset.historyEvents.map((event) => (
                <li key={event.id}>
                  <div>
                    <strong>{translateCode(t, "assetEventType", event.eventType, event.eventType)}</strong>
                    <small>{toDateTime(event.createdAt)}</small>
                  </div>
                  <p>{event.notes || t("assets.detail.noNote", undefined, "No note")}</p>
                </li>
              ))}
              {asset.historyEvents.length === 0 ? (
                <li>
                  <Card className="border-dashed">
                    <CardContent className="p-4 text-muted-foreground">
                      {t("assets.detail.noHistoryEvents", undefined, "No history events yet.")}
                    </CardContent>
                  </Card>
                </li>
              ) : null}
            </ol>
          </CardContent>
        </Card>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ActivityWidget entityType="INSTALLED_ASSET" entityId={asset.id} />
          <TimelinePanel entityType="INSTALLED_ASSET" entityId={asset.id} />
        </section>
      </div>
    </PermissionGate>
  );
}
