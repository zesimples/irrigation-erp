"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, apiRequest } from "@/lib/api-client";
import { StockLocation, WorkOrder } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";

const CLOSE_QUEUE_KEY = "irrigation_close_queue_v1";

interface QueuedCloseItem {
  id: string;
  workOrderId: string;
  workOrderType: WorkOrder["type"];
  completionNotes: string;
  closeReport: Record<string, unknown>;
  createdAt: string;
  retries: number;
}

function readCloseQueue(): QueuedCloseItem[] {
  if (typeof window === "undefined") {
    return [];
  }

  const raw = localStorage.getItem(CLOSE_QUEUE_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedCloseItem[]) : [];
  } catch {
    return [];
  }
}

function writeCloseQueue(items: QueuedCloseItem[]) {
  if (typeof window === "undefined") {
    return;
  }
  localStorage.setItem(CLOSE_QUEUE_KEY, JSON.stringify(items));
}

async function sendClosePayload(item: QueuedCloseItem) {
  if (item.workOrderType === "INSTALLATION") {
    await apiRequest(`installed-assets/work-orders/${item.workOrderId}/complete-installation`, {
      method: "POST",
      body: JSON.stringify({
        notes: item.completionNotes,
        closeReport: item.closeReport,
      }),
      headers: {
        "idempotency-key": `mobile-close-${item.id}`,
      },
    });
    return;
  }

  await apiRequest(`field-service/work-orders/${item.workOrderId}/complete`, {
    method: "POST",
    body: JSON.stringify({
      completionNotes: item.completionNotes,
      closeReport: item.closeReport,
    }),
  });
}

export default function WorkOrderDetailPage() {
  const params = useParams<{ workOrderId: string }>();
  const workOrderId = params.workOrderId;
  const [workOrder, setWorkOrder] = useState<WorkOrder | null>(null);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [selectedTechId, setSelectedTechId] = useState("");
  const { hasPermission } = useAuth();
  const { t } = useI18n();
  const [completionNotes, setCompletionNotes] = useState("");
  const [closeChecklist, setCloseChecklist] = useState({
    diagnostics: false,
    calibration: false,
    customerSignOff: false,
  });
  const [photosDraft, setPhotosDraft] = useState("");
  const [signatureName, setSignatureName] = useState("");
  const [signatureRole, setSignatureRole] = useState("");
  const [partsUsed, setPartsUsed] = useState([
    { productLabel: "", quantity: 1, unit: t("workOrderDetail.defaultPartUnit", undefined, "unit"), productId: "" },
  ]);
  const [queueCount, setQueueCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [closeMessage, setCloseMessage] = useState<string | null>(null);

  const technicians = useMemo(
    () =>
      locations
        .map((location) => location.technician)
        .filter((technician): technician is NonNullable<typeof technician> => Boolean(technician))
        .filter((tech, index, list) => list.findIndex((entry) => entry.id === tech.id) === index),
    [locations],
  );

  const refreshQueueCount = useCallback(() => {
    setQueueCount(readCloseQueue().length);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [workOrderData, locationData] = await Promise.all([
        api.getWorkOrder(workOrderId),
        api.listLocations().catch(() => []),
      ]);

      setWorkOrder(workOrderData);
      setLocations(locationData);
      setSelectedTechId(workOrderData.assignedTechnicianId || locationData[0]?.technician?.id || "");
      refreshQueueCount();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("workOrderDetail.error.load", undefined, "Failed to load work order"),
      );
    } finally {
      setLoading(false);
    }
  }, [refreshQueueCount, t, workOrderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const enqueueClose = useCallback((item: Omit<QueuedCloseItem, "id" | "createdAt" | "retries">) => {
    const queued: QueuedCloseItem = {
      ...item,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      retries: 0,
    };

    const current = readCloseQueue();
    writeCloseQueue([queued, ...current]);
    refreshQueueCount();
  }, [refreshQueueCount]);

  const retryQueue = useCallback(async () => {
    const current = readCloseQueue();
    if (current.length === 0) {
      setCloseMessage(t("workOrderDetail.queue.none", undefined, "No queued closes to retry."));
      return;
    }

    setBusy("retry-queue");
    const remaining: QueuedCloseItem[] = [];

    for (const item of current) {
      try {
        await sendClosePayload(item);
      } catch {
        remaining.push({ ...item, retries: item.retries + 1 });
      }
    }

    writeCloseQueue(remaining);
    refreshQueueCount();
    setBusy(null);
    setCloseMessage(
      remaining.length === 0
        ? t("workOrderDetail.queue.allSynced", undefined, "All queued closes synced successfully.")
        : t(
            "workOrderDetail.queue.remaining",
            { count: remaining.length },
            `${remaining.length} close operations still queued for retry.`,
          ),
    );

    await load();
  }, [load, refreshQueueCount, t]);

  useEffect(() => {
    if (!navigator.onLine || queueCount === 0) {
      return;
    }

    const timer = setTimeout(() => {
      void retryQueue();
    }, 1500);

    return () => clearTimeout(timer);
  }, [queueCount, retryQueue]);

  const buildCloseReport = useCallback(() => {
    const checklist = [
      {
        key: "diagnostics",
        label: t("workOrderDetail.checklist.diagnostics", undefined, "Diagnostics completed"),
        done: closeChecklist.diagnostics,
      },
      {
        key: "calibration",
        label: t("workOrderDetail.checklist.calibration", undefined, "Calibration completed"),
        done: closeChecklist.calibration,
      },
      {
        key: "customerSignOff",
        label: t("workOrderDetail.checklist.customerSignOff", undefined, "Customer sign-off obtained"),
        done: closeChecklist.customerSignOff,
      },
    ];

    const photos = photosDraft
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ localRef: line }));

    const normalizedParts = partsUsed
      .filter((part) => part.productLabel.trim() || part.productId.trim())
      .map((part) => ({
        productId: part.productId || undefined,
        productLabel: part.productLabel || undefined,
        quantity: Number(part.quantity) || 1,
        unit: part.unit || t("workOrderDetail.defaultPartUnit", undefined, "unit"),
      }));

    return {
      checklist,
      photos,
      signature: {
        signerName: signatureName || undefined,
        signerRole: signatureRole || undefined,
        signedAt: signatureName ? new Date().toISOString() : undefined,
        integrationHookId: "signature-provider-hook-v1",
      },
      partsUsed: normalizedParts,
      submittedFrom: "mobile-web-v1",
    };
  }, [closeChecklist, partsUsed, photosDraft, signatureName, signatureRole, t]);

  const submitCloseFlow = useCallback(async () => {
    if (!workOrder) {
      return;
    }

    const closeReport = buildCloseReport();
    const queuePayload = {
      workOrderId: workOrder.id,
      workOrderType: workOrder.type,
      completionNotes,
      closeReport,
    };

    if (!navigator.onLine) {
      enqueueClose(queuePayload);
      setCloseMessage(
        t("workOrderDetail.queue.offline", undefined, "Device offline. Close operation queued for retry."),
      );
      return;
    }

    setBusy("close-v1");
    setCloseMessage(null);

    try {
      await sendClosePayload({
        ...queuePayload,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        retries: 0,
      });
      setCloseMessage(
        t("workOrderDetail.queue.closed", undefined, "Work order closed successfully."),
      );
      await load();
    } catch {
      enqueueClose(queuePayload);
      setCloseMessage(
        t(
          "workOrderDetail.queue.failedQueued",
          undefined,
          "Close call failed. Operation was queued and will retry later.",
        ),
      );
    } finally {
      setBusy(null);
    }
  }, [buildCloseReport, completionNotes, enqueueClose, load, t, workOrder]);

  if (loading) {
    return <LoadingState label={t("workOrderDetail.loading", undefined, "Loading work order detail...")} />;
  }

  if (error) return <ErrorState error={error} onRetry={() => void load()} />;
  if (!workOrder) return <ErrorState error={t("workOrderDetail.notFound", undefined, "Work order not found")} />;

  return (
    <PermissionGate permission="field_service.work_orders.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("workOrderDetail.title", { number: workOrder.workOrderNumber }, `Work Order ${workOrder.workOrderNumber}`)}
          subtitle={`${translateCode(t, "workOrderType", workOrder.type, workOrder.type)} · ${workOrder.customer?.legalName || workOrder.customerId}`}
          actions={
            <Button variant="ghost" asChild>
              <Link href="/field-service/work-orders">
                {t("app.backToList")}
              </Link>
            </Button>
          }
        />

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("workOrderDetail.executionStatus", undefined, "Execution status")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                <li className="flex items-center justify-between">
                  <span>{t("dashboard.status", undefined, "Status")}</span>
                  <StatusBadge status={workOrder.status} />
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("workOrders.priority", undefined, "Priority")}</span>
                  <strong>{translateCode(t, "priority", workOrder.priority, workOrder.priority)}</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("workOrders.technician", undefined, "Assigned technician")}</span>
                  <strong>
                    {workOrder.assignedTechnician?.fullName || t("workOrders.unassigned", undefined, "Unassigned")}
                  </strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("workOrders.scheduledStart", undefined, "Scheduled start")}</span>
                  <strong>{workOrder.scheduledStart ? toDateTime(workOrder.scheduledStart) : t("app.notAvailable")}</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("workOrderDetail.completedAt", undefined, "Completed at")}</span>
                  <strong>{workOrder.completedAt ? toDateTime(workOrder.completedAt) : t("app.notAvailable")}</strong>
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("workOrderDetail.coverageChecks", undefined, "Coverage checks")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                <li className="rounded-lg border p-3 space-y-1">
                  {t("workOrderDetail.warranty", undefined, "Warranty")}: {workOrder.coverage?.warranty.active
                    ? t("status.ACTIVE")
                    : t("workOrderDetail.expiredOrUnavailable", undefined, "Expired / Not available")}
                </li>
                <li className="rounded-lg border p-3 space-y-1">
                  {t("workOrderDetail.warrantyUntil", undefined, "Warranty until")}: {workOrder.coverage?.warranty.until
                    ? toDateTime(workOrder.coverage.warranty.until)
                    : t("app.notAvailable")}
                </li>
                <li className="rounded-lg border p-3 space-y-1">
                  {t("workOrderDetail.contract", undefined, "Contract")}: {workOrder.coverage?.serviceContract?.contractNumber || t("workOrderDetail.noActiveContract", undefined, "No active contract")}
                </li>
                <li className="rounded-lg border p-3 space-y-1">
                  {t("workOrderDetail.includedVisitsLeft", undefined, "Included visits left")}: {workOrder.coverage?.serviceContract?.remainingVisits ?? t("app.notAvailable")}
                </li>
                <li className="rounded-lg border p-3 space-y-1">
                  {t("workOrderDetail.overallCoverage", undefined, "Overall coverage")}: {workOrder.coverage?.covered
                    ? t("workOrderDetail.covered", undefined, "Covered")
                    : t("workOrderDetail.notCovered", undefined, "Not covered")}
                </li>
              </ul>
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <CardTitle>{t("purchasing.actions", undefined, "Actions")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {hasPermission("field_service.assignments.write") ? (
                <div className="rounded-lg border p-3 bg-muted space-y-2">
                  <h3 className="font-medium">{t("workOrderDetail.assignTechnician", undefined, "Assign technician")}</h3>
                  <label>
                    {t("workOrders.technician", undefined, "Technician")}
                    <select
                      value={selectedTechId}
                      onChange={(event) => setSelectedTechId(event.target.value)}
                    >
                      <option value="">{t("workOrderDetail.selectTechnician", undefined, "Select technician")}</option>
                      {technicians.map((technician) => (
                        <option key={technician.id} value={technician.id}>
                          {technician.fullName} ({technician.email})
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    variant="outline"
                    disabled={!selectedTechId || busy === "assign"}
                    onClick={async () => {
                      setBusy("assign");
                      try {
                        await apiRequest(`field-service/work-orders/${workOrder.id}/assign-technician`, {
                          method: "POST",
                          body: JSON.stringify({ technicianUserId: selectedTechId }),
                        });
                        await load();
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {busy === "assign"
                      ? t("workOrderDetail.assigning", undefined, "Assigning...")
                      : t("workOrderDetail.assign", undefined, "Assign")}
                  </Button>
                </div>
              ) : null}

              {hasPermission("field_service.work_orders.write") ? (
                <div className="rounded-lg border p-3 bg-muted space-y-2">
                  <h3 className="font-medium">{t("workOrderDetail.startOrder", undefined, "Start order")}</h3>
                  <p className="text-sm text-muted-foreground">
                    {t(
                      "workOrderDetail.startHelp",
                      undefined,
                      "Moves ASSIGNED work orders into IN_PROGRESS state.",
                    )}
                  </p>
                  <Button
                    variant="outline"
                    disabled={busy === "start" || workOrder.status !== "ASSIGNED"}
                    onClick={async () => {
                      setBusy("start");
                      try {
                        await apiRequest(`field-service/work-orders/${workOrder.id}/start`, {
                          method: "POST",
                        });
                        await load();
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {busy === "start"
                      ? t("workOrderDetail.starting", undefined, "Starting...")
                      : t("workOrderDetail.startWorkOrder", undefined, "Start work order")}
                  </Button>
                </div>
              ) : null}

              {hasPermission("field_service.work_orders.write") ? (
                <div className="rounded-lg border p-3 bg-muted space-y-2">
                  <h3 className="font-medium">{t("workOrderDetail.mobileCloseTitle", undefined, "Mobile close flow v1")}</h3>
                  <p className="text-sm text-muted-foreground">
                    {t(
                      "workOrderDetail.mobileCloseHelp",
                      undefined,
                      "One-screen close with checklist, photo hooks, signature hooks and parts usage.",
                    )}
                  </p>

                  <label>
                    {t("workOrderDetail.completionNotes", undefined, "Completion notes")}
                    <Textarea
                      rows={3}
                      value={completionNotes}
                      onChange={(event) => setCompletionNotes(event.target.value)}
                    />
                  </label>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label>
                      <input
                        type="checkbox"
                        checked={closeChecklist.diagnostics}
                        onChange={(event) =>
                          setCloseChecklist((prev) => ({ ...prev, diagnostics: event.target.checked }))
                        }
                      />
                      {t("workOrderDetail.checklist.diagnosticsComplete", undefined, "Diagnostics complete")}
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={closeChecklist.calibration}
                        onChange={(event) =>
                          setCloseChecklist((prev) => ({ ...prev, calibration: event.target.checked }))
                        }
                      />
                      {t("workOrderDetail.checklist.calibrationComplete", undefined, "Calibration complete")}
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={closeChecklist.customerSignOff}
                        onChange={(event) =>
                          setCloseChecklist((prev) => ({ ...prev, customerSignOff: event.target.checked }))
                        }
                      />
                      {t("workOrderDetail.checklist.customerSignOffCaptured", undefined, "Customer sign-off captured")}
                    </label>
                  </div>

                  <label>
                    {t("workOrderDetail.photoHooks", undefined, "Photo hook refs (one per line)")}
                    <Textarea
                      rows={2}
                      value={photosDraft}
                      onChange={(event) => setPhotosDraft(event.target.value)}
                      placeholder="before.jpg&#10;after.jpg"
                    />
                  </label>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label>
                      {t("workOrderDetail.signatureName", undefined, "Signature name")}
                      <Input
                        value={signatureName}
                        onChange={(event) => setSignatureName(event.target.value)}
                        placeholder={t("workOrderDetail.signatureNamePlaceholder", undefined, "João Silva")}
                      />
                    </label>
                    <label>
                      {t("workOrderDetail.signatureRole", undefined, "Signature role")}
                      <Input
                        value={signatureRole}
                        onChange={(event) => setSignatureRole(event.target.value)}
                        placeholder={t("workOrderDetail.defaultSignatureRole", undefined, "Farm manager")}
                      />
                    </label>
                  </div>

                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("workOrderDetail.partSku", undefined, "Part / SKU")}</TableHead>
                        <TableHead>{t("sales.order.qty", undefined, "Qty")}</TableHead>
                        <TableHead>{t("workOrderDetail.unit", undefined, "Unit")}</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {partsUsed.map((part, index) => (
                        <TableRow key={`part-${index}`}>
                          <TableCell>
                            <Input
                              value={part.productLabel}
                              onChange={(event) =>
                                setPartsUsed((prev) =>
                                  prev.map((entry, partIndex) =>
                                    partIndex === index
                                      ? { ...entry, productLabel: event.target.value }
                                      : entry,
                                  ),
                                )
                              }
                              placeholder={t("workOrderDetail.partPlaceholder", undefined, "Pressure nozzle")}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={1}
                              value={part.quantity}
                              onChange={(event) =>
                                setPartsUsed((prev) =>
                                  prev.map((entry, partIndex) =>
                                    partIndex === index
                                      ? { ...entry, quantity: Number(event.target.value) }
                                      : entry,
                                  ),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              value={part.unit}
                              onChange={(event) =>
                                setPartsUsed((prev) =>
                                  prev.map((entry, partIndex) =>
                                    partIndex === index ? { ...entry, unit: event.target.value } : entry,
                                  ),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setPartsUsed((prev) => prev.filter((_, partIndex) => partIndex !== index))
                              }
                            >
                              {t("app.remove")}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      onClick={() =>
                        setPartsUsed((prev) => [
                          ...prev,
                          {
                            productLabel: "",
                            quantity: 1,
                            unit: t("workOrderDetail.defaultPartUnit", undefined, "unit"),
                            productId: "",
                          },
                        ])
                      }
                    >
                      {t("workOrderDetail.addPartLine", undefined, "Add part line")}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy === "retry-queue"}
                      onClick={() => void retryQueue()}
                    >
                      {busy === "retry-queue"
                        ? t("workOrderDetail.retrying", undefined, "Retrying...")
                        : t("workOrderDetail.retryQueued", { count: queueCount }, `Retry queued closes (${queueCount})`)}
                    </Button>
                    <Button
                      disabled={busy === "close-v1" || workOrder.status === "COMPLETED"}
                      onClick={() => void submitCloseFlow()}
                    >
                      {busy === "close-v1"
                        ? t("workOrderDetail.submitting", undefined, "Submitting...")
                        : t("workOrderDetail.submitCloseFlow", undefined, "Submit close flow")}
                    </Button>
                  </div>

                  {closeMessage ? <p className="text-muted-foreground text-sm">{closeMessage}</p> : null}
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {workOrder.closeReport ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{t("workOrderDetail.closeReport", undefined, "Close report")}</CardTitle>
                <StatusBadge status="COMPLETED" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-medium mb-2">{t("workOrderDetail.completionNotes", undefined, "Completion notes")}</h4>
                  <p>{workOrder.closeReport.summaryNotes || t("app.notAvailable")}</p>

                  {Array.isArray(workOrder.closeReport.checklist) && workOrder.closeReport.checklist.length > 0 ? (
                    <div className="mt-4">
                      <h4 className="font-medium mb-2">{t("workOrderDetail.checklist.title", undefined, "Checklist")}</h4>
                      <ul className="space-y-2">
                        {(workOrder.closeReport.checklist as Array<{ label: string; done: boolean }>).map(
                          (item, i) => (
                            <li key={i} className="rounded-lg border p-3 space-y-1">
                              {item.done ? "✓" : "✗"} {item.label}
                            </li>
                          ),
                        )}
                      </ul>
                    </div>
                  ) : null}
                </div>

                <div>
                  {workOrder.closeReport.signature &&
                  typeof workOrder.closeReport.signature === "object" &&
                  "signerName" in workOrder.closeReport.signature ? (
                    <div>
                      <h4 className="font-medium mb-2">{t("workOrderDetail.signature", undefined, "Signature")}</h4>
                      <ul className="space-y-2">
                        <li className="flex items-center justify-between">
                          <span>{t("workOrderDetail.signerName", undefined, "Signed by")}</span>
                          <strong>{String((workOrder.closeReport.signature as Record<string, unknown>).signerName ?? t("app.notAvailable"))}</strong>
                        </li>
                        <li className="flex items-center justify-between">
                          <span>{t("workOrderDetail.signerRole", undefined, "Role")}</span>
                          <strong>{String((workOrder.closeReport.signature as Record<string, unknown>).signerRole ?? t("app.notAvailable"))}</strong>
                        </li>
                        <li className="flex items-center justify-between">
                          <span>{t("workOrderDetail.signedAt", undefined, "Signed at")}</span>
                          <strong>{(workOrder.closeReport.signature as Record<string, unknown>).signedAt ? toDateTime(String((workOrder.closeReport.signature as Record<string, unknown>).signedAt)) : t("app.notAvailable")}</strong>
                        </li>
                      </ul>
                    </div>
                  ) : null}

                  {Array.isArray(workOrder.closeReport.partsUsed) && workOrder.closeReport.partsUsed.length > 0 ? (
                    <div className="mt-4">
                      <h4 className="font-medium mb-2">{t("workOrderDetail.partsUsed", undefined, "Parts used")}</h4>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{t("workOrderDetail.partSku", undefined, "Part / SKU")}</TableHead>
                            <TableHead>{t("sales.order.qty", undefined, "Qty")}</TableHead>
                            <TableHead>{t("workOrderDetail.unit", undefined, "Unit")}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(workOrder.closeReport.partsUsed as Array<{ productLabel?: string; productId?: string; quantity: number; unit: string }>).map(
                            (part, i) => (
                              <TableRow key={i}>
                                <TableCell>{part.productLabel ?? part.productId ?? "—"}</TableCell>
                                <TableCell>{part.quantity}</TableCell>
                                <TableCell>{part.unit}</TableCell>
                              </TableRow>
                            ),
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ActivityWidget entityType="WORK_ORDER" entityId={workOrder.id} />
          <TimelinePanel entityType="WORK_ORDER" entityId={workOrder.id} />
        </section>
      </div>
    </PermissionGate>
  );
}
