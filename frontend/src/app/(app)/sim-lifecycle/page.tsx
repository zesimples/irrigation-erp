"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeftRight, History, Plus, Wifi, WifiOff } from "lucide-react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination, paginateItems } from "@/components/ui/pagination";
import { api } from "@/lib/api-client";
import { ConnectivityAnomaly, InstalledAsset, SimCard } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { useI18n } from "@/components/providers/i18n-provider";

const PAGE_SIZE = 20;

type SwapHistoryEntry = {
  id: string;
  oldIccid: string | null;
  newIccid: string | null;
  swappedAt: string;
  swappedBy?: { id: string; fullName: string } | null;
};

function iccidShort(iccid: string) {
  if (iccid.length <= 12) return iccid;
  return `${iccid.slice(0, 6)}…${iccid.slice(-4)}`;
}

export default function SimLifecyclePage() {
  const { t } = useI18n();
  const [sims, setSims] = useState<SimCard[]>([]);
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [anomalies, setAnomalies] = useState<ConnectivityAnomaly[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // ── Assign dialog ─────────────────────────────────────────────────────────
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({ assetId: "", iccid: "", carrier: "", dataPlan: "" });

  // ── Swap dialog ───────────────────────────────────────────────────────────
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState<SimCard | null>(null);
  const [swapForm, setSwapForm] = useState({ newIccid: "", reason: "" });

  // ── History dialog ────────────────────────────────────────────────────────
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<SimCard | null>(null);
  const [simHistory, setSimHistory] = useState<SwapHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [simData, assetData, anomalyData] = await Promise.all([
        api.listSims(),
        api.listInstalledAssets(),
        api.listConnectivityAnomalies(),
      ]);
      setSims(simData);
      setAssets(assetData);
      setAnomalies(anomalyData);
      setAssignForm((prev) => ({
        ...prev,
        assetId: prev.assetId || assetData[0]?.id || "",
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("simLifecycle.error.load"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const text = query.toLowerCase().trim();
    setPage(1);
    if (!text) return sims;
    return sims.filter((s) =>
      [s.iccid, s.carrier, s.dataPlan, s.installedAsset?.assetTag]
        .filter(Boolean).join(" ").toLowerCase().includes(text),
    );
  }, [sims, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = paginateItems(filtered, page, PAGE_SIZE);

  // ── Actions ───────────────────────────────────────────────────────────────

  async function handleAssign() {
    if (!assignForm.assetId || !assignForm.iccid) return;
    setFormError(null);
    setBusy("assign");
    try {
      await api.createSim({
        iccid: assignForm.iccid,
        carrier: assignForm.carrier || undefined,
        dataPlan: assignForm.dataPlan || undefined,
      });
      await api.assignSim(assignForm.assetId, assignForm.iccid);
      setAssignOpen(false);
      setAssignForm((prev) => ({ ...prev, iccid: "", carrier: "", dataPlan: "" }));
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to assign SIM");
    } finally {
      setBusy(null);
    }
  }

  function openSwap(sim: SimCard) {
    setSwapTarget(sim);
    setSwapForm({ newIccid: "", reason: "" });
    setFormError(null);
    setSwapOpen(true);
  }

  async function handleSwap() {
    if (!swapTarget?.installedAsset?.id || !swapForm.newIccid) return;
    setFormError(null);
    setBusy("swap");
    try {
      await api.createSim({ iccid: swapForm.newIccid });
      await api.assignSim(swapTarget.installedAsset.id, swapForm.newIccid);
      setSwapOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to swap SIM");
    } finally {
      setBusy(null);
    }
  }

  async function openHistory(sim: SimCard) {
    setHistoryTarget(sim);
    setHistoryOpen(true);
    setSimHistory([]);
    if (!sim.installedAsset?.id) return;
    setHistoryLoading(true);
    try {
      const history = await api.getSimHistory(sim.installedAsset.id);
      setSimHistory(history);
    } finally {
      setHistoryLoading(false);
    }
  }

  if (loading) return <LoadingState label={t("simLifecycle.loading")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  const unassigned = sims.filter((s) => !s.installedAsset);
  const assigned = sims.filter((s) => s.installedAsset);

  return (
    <PermissionGate permission="installed_assets.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("simLifecycle.title")}
          subtitle={t("simLifecycle.subtitle")}
          actions={
            <div className="flex gap-2">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("simLifecycle.searchPlaceholder")}
                className="w-64"
              />
              <Button onClick={() => { setFormError(null); setAssignOpen(true); }}>
                <Plus className="h-4 w-4 mr-1.5" />
                {t("simLifecycle.assignSim")}
              </Button>
            </div>
          }
        />

        {/* ── KPI strip ──────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Total SIMs", value: sims.length, icon: <Wifi className="h-4 w-4 text-blue-500" /> },
            { label: "Assigned", value: assigned.length, icon: <Wifi className="h-4 w-4 text-green-500" /> },
            { label: "Unassigned", value: unassigned.length, icon: <WifiOff className="h-4 w-4 text-muted-foreground" /> },
            { label: "Anomalies", value: anomalies.length, icon: <AlertTriangle className="h-4 w-4 text-amber-500" /> },
          ].map(({ label, value, icon }) => (
            <Card key={label}>
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">{label}</p>
                  {icon}
                </div>
                <p className="text-2xl font-semibold mt-1">{value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* ── SIM table ──────────────────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("simLifecycle.title")}</CardTitle>
              <span className="text-muted-foreground text-sm">
                {t("simLifecycle.rowsCount", { count: filtered.length })}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("simLifecycle.iccid")}</TableHead>
                  <TableHead>{t("simLifecycle.carrier")} / {t("simLifecycle.plan")}</TableHead>
                  <TableHead>{t("simLifecycle.assetTag")}</TableHead>
                  <TableHead>{t("simLifecycle.installationDate")}</TableHead>
                  <TableHead>{t("dashboard.status")}</TableHead>
                  <TableHead className="text-right">{t("dashboard.action")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((sim) => (
                  <TableRow key={sim.iccid}>
                    <TableCell>
                      <span
                        className="font-mono text-sm cursor-default"
                        title={sim.iccid}
                      >
                        {iccidShort(sim.iccid)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">{sim.carrier ?? <span className="text-muted-foreground">—</span>}</div>
                      {sim.dataPlan && (
                        <div className="text-xs text-muted-foreground">{sim.dataPlan}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      {sim.installedAsset ? (
                        <span className="font-medium">{sim.installedAsset.assetTag}</span>
                      ) : (
                        <span className="text-muted-foreground text-sm italic">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {sim.installedAsset?.installationDate
                        ? toDateTime(sim.installedAsset.installationDate)
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={sim.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        {sim.installedAsset && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openSwap(sim)}
                              title={t("simLifecycle.swapSim")}
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5 mr-1" />
                              {t("simLifecycle.swapSim")}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void openHistory(sim)}
                              title={t("simLifecycle.swapHistory")}
                            >
                              <History className="h-3.5 w-3.5 mr-1" />
                              {t("simLifecycle.swapHistory")}
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      {query ? `No SIM cards match "${query}".` : t("simLifecycle.noSims")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            {totalPages > 1 && (
              <div className="pt-4 border-t mt-4">
                <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
              </div>
            )}
          </CardContent>
        </Card>

        {/* ── Anomalies ──────────────────────────────────────────────────── */}
        {anomalies.length > 0 && (
          <Card className="border-amber-200">
            <CardHeader>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <CardTitle>{t("simLifecycle.anomalies")}</CardTitle>
                <span className="ml-auto text-sm text-muted-foreground">{anomalies.length} detected</span>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("simLifecycle.assetTag")}</TableHead>
                    <TableHead>{t("simLifecycle.iccid")}</TableHead>
                    <TableHead>{t("simLifecycle.anomalyType")}</TableHead>
                    <TableHead>SIM {t("dashboard.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {anomalies.map((a) => (
                    <TableRow key={a.assetId} className="bg-amber-50/40">
                      <TableCell className="font-medium">{a.assetTag}</TableCell>
                      <TableCell>
                        <span className="font-mono text-sm" title={a.simIccid ?? undefined}>
                          {a.simIccid ? iccidShort(a.simIccid) : "—"}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">{a.anomaly}</TableCell>
                      <TableCell>
                        {a.simStatus ? <StatusBadge status={a.simStatus} /> : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {/* ── Assign SIM dialog ──────────────────────────────────────────── */}
        <Dialog open={assignOpen} onOpenChange={(open) => { setAssignOpen(open); if (!open) setFormError(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("simLifecycle.assignSim")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <FormField label={t("simLifecycle.selectAsset")} required>
                <select
                  value={assignForm.assetId}
                  onChange={(e) => setAssignForm((prev) => ({ ...prev, assetId: e.target.value }))}
                >
                  <option value="">— select asset —</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>{a.assetTag}</option>
                  ))}
                </select>
              </FormField>
              <FormField label={t("simLifecycle.iccid")} required>
                <Input
                  value={assignForm.iccid}
                  onChange={(e) => setAssignForm((prev) => ({ ...prev, iccid: e.target.value }))}
                  placeholder="89314404000012345678"
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label={t("simLifecycle.carrier")}>
                  <Input
                    value={assignForm.carrier}
                    onChange={(e) => setAssignForm((prev) => ({ ...prev, carrier: e.target.value }))}
                    placeholder="e.g. NOS, Vodafone"
                  />
                </FormField>
                <FormField label={t("simLifecycle.plan")}>
                  <Input
                    value={assignForm.dataPlan}
                    onChange={(e) => setAssignForm((prev) => ({ ...prev, dataPlan: e.target.value }))}
                    placeholder="e.g. IoT-1GB"
                  />
                </FormField>
              </div>
              {formError && <p className="text-sm text-destructive">{formError}</p>}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAssignOpen(false)}>
                {t("app.clear")}
              </Button>
              <Button
                disabled={busy === "assign" || !assignForm.iccid || !assignForm.assetId}
                onClick={() => void handleAssign()}
              >
                {busy === "assign" ? t("simLifecycle.assigning") : t("simLifecycle.assignSim")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Swap SIM dialog ────────────────────────────────────────────── */}
        <Dialog open={swapOpen} onOpenChange={(open) => { setSwapOpen(open); if (!open) setFormError(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("simLifecycle.swapSim")}</DialogTitle>
            </DialogHeader>
            {swapTarget && (
              <div className="space-y-4 py-2">
                <div className="rounded-md bg-muted px-4 py-3 text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Asset</span>
                    <span className="font-medium">{swapTarget.installedAsset?.assetTag}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Current ICCID</span>
                    <span className="font-mono">{iccidShort(swapTarget.iccid)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Carrier</span>
                    <span>{swapTarget.carrier ?? "—"}</span>
                  </div>
                </div>
                <FormField label={t("simLifecycle.newIccid")} required>
                  <Input
                    value={swapForm.newIccid}
                    onChange={(e) => setSwapForm((prev) => ({ ...prev, newIccid: e.target.value }))}
                    placeholder="89314404000099999999"
                  />
                </FormField>
                <FormField label={t("simLifecycle.swapReason")}>
                  <Input
                    value={swapForm.reason}
                    onChange={(e) => setSwapForm((prev) => ({ ...prev, reason: e.target.value }))}
                    placeholder="e.g. Damaged SIM, plan upgrade"
                  />
                </FormField>
                {formError && <p className="text-sm text-destructive">{formError}</p>}
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setSwapOpen(false)}>
                {t("app.clear")}
              </Button>
              <Button
                disabled={busy === "swap" || !swapForm.newIccid}
                onClick={() => void handleSwap()}
              >
                {busy === "swap" ? t("simLifecycle.swapping") : t("simLifecycle.swapSim")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Swap History dialog ────────────────────────────────────────── */}
        <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {t("simLifecycle.swapHistory")}
                {historyTarget && (
                  <span className="ml-2 font-normal text-muted-foreground text-base">
                    — {historyTarget.installedAsset?.assetTag ?? historyTarget.iccid}
                  </span>
                )}
              </DialogTitle>
            </DialogHeader>
            <div className="py-2">
              {historyLoading ? (
                <p className="text-sm text-muted-foreground text-center py-6">Loading history…</p>
              ) : simHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">{t("simLifecycle.noSwapHistory")}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("simLifecycle.swappedAt")}</TableHead>
                      <TableHead>{t("simLifecycle.oldIccid")}</TableHead>
                      <TableHead>{t("simLifecycle.newIccid")}</TableHead>
                      <TableHead>{t("workOrders.technician")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {simHistory.map((ev) => (
                      <TableRow key={ev.id}>
                        <TableCell className="text-sm">{toDateTime(ev.swappedAt)}</TableCell>
                        <TableCell>
                          <span className="font-mono text-sm" title={ev.oldIccid ?? undefined}>
                            {ev.oldIccid ? iccidShort(ev.oldIccid) : "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono text-sm" title={ev.newIccid ?? undefined}>
                            {ev.newIccid ? iccidShort(ev.newIccid) : "—"}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm">
                          {ev.swappedBy?.fullName ?? <span className="text-muted-foreground">—</span>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </PermissionGate>
  );
}
