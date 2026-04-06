"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination, paginateItems } from "@/components/ui/pagination";
import { api } from "@/lib/api-client";
import { AppLicense, Customer, InstalledAsset, LicenseTransitionEntry, ServiceFeeCatalogue } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { useI18n } from "@/components/providers/i18n-provider";

const PAGE_SIZE = 20;

export default function LicensingPage() {
  const { t } = useI18n();
  const [licenses, setLicenses] = useState<AppLicense[]>([]);
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [catalogues, setCatalogues] = useState<ServiceFeeCatalogue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);

  const [assignForm, setAssignForm] = useState({ customerId: "", installedAssetId: "" });
  const [selectedLicense, setSelectedLicense] = useState<AppLicense | null>(null);
  const [history, setHistory] = useState<LicenseTransitionEntry[]>([]);
  const [suspensionResult, setSuspensionResult] = useState<{ suspended: number; reactivated: number; skipped: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [licenseData, assetData, customerData, catalogueData] = await Promise.all([
        api.listLicenses(),
        api.listInstalledAssets(),
        api.listCustomers(),
        api.listFeeCatalogue(),
      ]);
      setLicenses(licenseData);
      setAssets(assetData);
      setCustomers(customerData);
      setCatalogues(catalogueData.filter((c) => c.active));
      if (!assignForm.customerId && customerData[0]) {
        setAssignForm((prev) => ({ ...prev, customerId: customerData[0].id }));
      }
      if (!assignForm.installedAssetId && assetData[0]) {
        setAssignForm((prev) => ({ ...prev, installedAssetId: assetData[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("licensing.error.load"));
    } finally {
      setLoading(false);
    }
  }, [t, assignForm.customerId, assignForm.installedAssetId]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const text = query.toLowerCase().trim();
    setPage(1);
    if (!text) return licenses;
    return licenses.filter((l) =>
      [l.installedAsset?.assetTag, l.customer?.legalName, l.customer?.code]
        .filter(Boolean).join(" ").toLowerCase().includes(text),
    );
  }, [licenses, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = paginateItems(filtered, page, PAGE_SIZE);

  async function handleAssign() {
    if (!assignForm.customerId || !assignForm.installedAssetId) return;
    setBusy("assign");
    try {
      await api.createLicense({
        customerId: assignForm.customerId,
        installedAssetId: assignForm.installedAssetId,
      });
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function loadHistory(license: AppLicense) {
    setSelectedLicense(license);
    const detail = await api.getLicense(license.id).catch(() => null);
    setHistory(detail?.transitions ?? []);
  }

  async function handleRunSuspensionCheck() {
    setBusy("suspension");
    try {
      const result = await api.runLicenseSuspensionCheck();
      setSuspensionResult(result);
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <LoadingState label={t("licensing.loading")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="licensing.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("licensing.title")}
          subtitle={t("licensing.subtitle")}
          actions={
            <div className="flex gap-2 items-center">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("licensing.searchPlaceholder")}
              />
              <Button variant="outline" disabled={busy === "suspension"} onClick={() => void handleRunSuspensionCheck()}>
                {busy === "suspension" ? t("licensing.running") : t("licensing.runSuspensionCheck")}
              </Button>
            </div>
          }
        />

        {suspensionResult && (
          <Card>
            <CardContent className="pt-4">
              <div className="flex gap-6 text-sm">
                <span>Suspended: <strong>{suspensionResult.suspended}</strong></span>
                <span>Reactivated: <strong>{suspensionResult.reactivated}</strong></span>
                <span>Skipped: <strong>{suspensionResult.skipped}</strong></span>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("licensing.title")}</CardTitle>
              <span className="text-muted-foreground text-sm">
                {t("licensing.rowsCount", { count: filtered.length })}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("licensing.assetTag")}</TableHead>
                  <TableHead>{t("licensing.customer")}</TableHead>
                  <TableHead>{t("licensing.licenseStatus")}</TableHead>
                  <TableHead>{t("crm.clients.created")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((license) => (
                  <TableRow key={license.id}>
                    <TableCell>{license.installedAsset?.assetTag ?? license.installedAssetId}</TableCell>
                    <TableCell>{license.customer?.legalName ?? license.customerId}</TableCell>
                    <TableCell><StatusBadge status={license.status} /></TableCell>
                    <TableCell>{toDateTime(license.createdAt)}</TableCell>
                    <TableCell className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => void loadHistory(license)}>
                        {t("licensing.history")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      {t("licensing.noLicenses")}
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

        {selectedLicense && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>
                  {t("licensing.history")} — {selectedLicense.installedAsset?.assetTag}
                </CardTitle>
                <Button size="sm" variant="outline" onClick={() => { setSelectedLicense(null); setHistory([]); }}>
                  {t("app.clear")}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("licensing.transitionAt")}</TableHead>
                    <TableHead>{t("licensing.fromStatus")}</TableHead>
                    <TableHead>{t("licensing.toStatus")}</TableHead>
                    <TableHead>{t("interventions.damageDescription")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        {t("licensing.noHistory")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    history.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell>{toDateTime(entry.triggeredAt)}</TableCell>
                        <TableCell><StatusBadge status={entry.oldStatus} /></TableCell>
                        <TableCell><StatusBadge status={entry.newStatus} /></TableCell>
                        <TableCell className="text-sm text-muted-foreground">{entry.reason}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle>{t("licensing.assignLicense")}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <label>
              {t("licensing.customer")}
              <select
                value={assignForm.customerId}
                onChange={(e) => setAssignForm((prev) => ({ ...prev, customerId: e.target.value }))}
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.code} · {c.legalName}</option>
                ))}
              </select>
            </label>
            <label>
              {t("licensing.assetTag")}
              <select
                value={assignForm.installedAssetId}
                onChange={(e) => setAssignForm((prev) => ({ ...prev, installedAssetId: e.target.value }))}
              >
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>{a.assetTag}</option>
                ))}
              </select>
            </label>
            {catalogues.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {t("licensing.feeCatalogue")}: {catalogues.map((c) => c.code).join(", ")}
              </p>
            )}
            <Button
              disabled={busy === "assign" || !assignForm.customerId || !assignForm.installedAssetId}
              onClick={() => void handleAssign()}
            >
              {busy === "assign" ? t("licensing.assigning") : t("licensing.assignLicense")}
            </Button>
          </CardContent>
        </Card>
      </div>
    </PermissionGate>
  );
}
