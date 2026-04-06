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
import { api, apiRequest } from "@/lib/api-client";
import { AnnualFeeInvoiceLine, BillingSchedule, ServiceFeeCatalogue } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { useI18n } from "@/components/providers/i18n-provider";

const PAGE_SIZE = 20;

export default function BillingEnginePage() {
  const { t } = useI18n();
  const [schedules, setSchedules] = useState<BillingSchedule[]>([]);
  const [catalogues, setCatalogues] = useState<ServiceFeeCatalogue[]>([]);
  const [invoiceLines, setInvoiceLines] = useState<AnnualFeeInvoiceLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);

  const [catalogueForm, setCatalogueForm] = useState({ code: "", name: "", unitPrice: "", currency: "EUR" });
  const [catalogueSaving, setCatalogueSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalogueData, invoiceData] = await Promise.all([
        api.listFeeCatalogue(),
        api.listPendingInvoiceLines(),
      ]);
      setCatalogues(catalogueData);
      setInvoiceLines(invoiceData);
      // Fetch schedules for first few assets with pending lines
      const assetIds = [...new Set(invoiceData.map((l) => l.schedule?.installedAsset?.id).filter(Boolean) as string[])];
      const scheduleResults = await Promise.all(
        assetIds.slice(0, 50).map((id) => api.getBillingSchedule(id).catch(() => null)),
      );
      setSchedules(scheduleResults.filter(Boolean) as BillingSchedule[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("billingEngine.error.load"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const text = query.toLowerCase().trim();
    setPage(1);
    if (!text) return schedules;
    return schedules.filter((s) =>
      [s.installedAsset?.assetTag, s.installedAsset?.customerId].filter(Boolean).join(" ").toLowerCase().includes(text),
    );
  }, [schedules, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = paginateItems(filtered, page, PAGE_SIZE);

  async function handleAdvanceBilling() {
    setBusy("advance");
    try {
      await apiRequest("billing-engine/advance", { method: "POST" });
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function handleCreateCatalogue() {
    if (!catalogueForm.code || !catalogueForm.name || !catalogueForm.unitPrice) return;
    setCatalogueSaving(true);
    try {
      await api.createFeeCatalogue({
        code: catalogueForm.code,
        name: catalogueForm.name,
        unitPrice: Number(catalogueForm.unitPrice),
        currency: catalogueForm.currency || undefined,
      });
      setCatalogueForm({ code: "", name: "", unitPrice: "", currency: "EUR" });
      await load();
    } finally {
      setCatalogueSaving(false);
    }
  }

  if (loading) return <LoadingState label={t("billingEngine.loading")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="billing.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("billingEngine.title")}
          subtitle={t("billingEngine.subtitle")}
          actions={
            <div className="flex gap-2 items-center">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("billingEngine.searchPlaceholder")}
              />
              <Button variant="outline" disabled={busy === "advance"} onClick={() => void handleAdvanceBilling()}>
                {busy === "advance" ? t("billingEngine.advancing") : t("billingEngine.advanceBilling")}
              </Button>
            </div>
          }
        />

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("billingEngine.schedule")}</CardTitle>
              <span className="text-muted-foreground text-sm">
                {t("billingEngine.rowsCount", { count: filtered.length })}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("billingEngine.assetTag")}</TableHead>
                  <TableHead>{t("billingEngine.recurrence")}</TableHead>
                  <TableHead>{t("billingEngine.nextBillingDate")}</TableHead>
                  <TableHead>{t("dashboard.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.installedAsset?.assetTag ?? s.installedAssetId}</TableCell>
                    <TableCell>{s.recurrence}</TableCell>
                    <TableCell>{toDateTime(s.nextDueDate)}</TableCell>
                    <TableCell><StatusBadge status={s.status} /></TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      {t("billingEngine.noSchedules")}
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

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("billingEngine.invoiceLines")}</CardTitle>
              <span className="text-muted-foreground text-sm">{invoiceLines.length}</span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("billingEngine.assetTag")}</TableHead>
                  <TableHead>{t("billingEngine.catalogueName")}</TableHead>
                  <TableHead>{t("billingEngine.dueDate")}</TableHead>
                  <TableHead>{t("billingEngine.lineAmount")}</TableHead>
                  <TableHead>{t("dashboard.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoiceLines.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      {t("billingEngine.noInvoiceLines")}
                    </TableCell>
                  </TableRow>
                ) : (
                  invoiceLines.map((line) => (
                    <TableRow key={line.id}>
                      <TableCell>{line.schedule?.installedAsset?.assetTag ?? t("app.notAvailable")}</TableCell>
                      <TableCell>{line.feeCatalogue?.name ?? line.feeCatalogueId}</TableCell>
                      <TableCell>{toDateTime(line.dueDate)}</TableCell>
                      <TableCell>{Number(line.unitPrice).toFixed(2)} {line.feeCatalogue?.currency ?? ""}</TableCell>
                      <TableCell><StatusBadge status={line.status} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle>{t("billingEngine.feeCatalogues")}</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("billingEngine.catalogueCode")}</TableHead>
                    <TableHead>{t("billingEngine.catalogueName")}</TableHead>
                    <TableHead>{t("billingEngine.amount")}</TableHead>
                    <TableHead>{t("billingEngine.currency")}</TableHead>
                    <TableHead>{t("dashboard.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {catalogues.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        {t("billingEngine.noFeeCatalogues")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    catalogues.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-mono text-sm">{c.code}</TableCell>
                        <TableCell>{c.name}</TableCell>
                        <TableCell>{Number(c.unitPrice).toFixed(2)}</TableCell>
                        <TableCell>{c.currency}</TableCell>
                        <TableCell><StatusBadge status={c.active ? "ACTIVE" : "INACTIVE"} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t("billingEngine.createCatalogue")}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <label>
                {t("billingEngine.catalogueCode")}
                <Input
                  value={catalogueForm.code}
                  onChange={(e) => setCatalogueForm((prev) => ({ ...prev, code: e.target.value }))}
                  placeholder="CONN-ANNUAL"
                />
              </label>
              <label>
                {t("billingEngine.catalogueName")}
                <Input
                  value={catalogueForm.name}
                  onChange={(e) => setCatalogueForm((prev) => ({ ...prev, name: e.target.value }))}
                />
              </label>
              <label>
                {t("billingEngine.amount")}
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={catalogueForm.unitPrice}
                  onChange={(e) => setCatalogueForm((prev) => ({ ...prev, unitPrice: e.target.value }))}
                />
              </label>
              <label>
                {t("billingEngine.currency")}
                <Input
                  value={catalogueForm.currency}
                  onChange={(e) => setCatalogueForm((prev) => ({ ...prev, currency: e.target.value }))}
                  placeholder="EUR"
                />
              </label>
              <Button
                disabled={catalogueSaving || !catalogueForm.code || !catalogueForm.name || !catalogueForm.unitPrice}
                onClick={() => void handleCreateCatalogue()}
              >
                {catalogueSaving ? t("billingEngine.catalogueSaving") : t("billingEngine.createCatalogue")}
              </Button>
            </CardContent>
          </Card>
        </section>
      </div>
    </PermissionGate>
  );
}
