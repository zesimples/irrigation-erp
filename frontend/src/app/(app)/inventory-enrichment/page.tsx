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
import { EnrichedProduct, EnrichedStockAlert } from "@/lib/types";
import { useI18n } from "@/components/providers/i18n-provider";

const PAGE_SIZE = 20;

export default function InventoryEnrichmentPage() {
  const { t } = useI18n();
  const [products, setProducts] = useState<EnrichedProduct[]>([]);
  const [alerts, setAlerts] = useState<EnrichedStockAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ manufacturer: "", oemModel: "", leadTimeDays: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [productData, alertData] = await Promise.all([
        api.listEnrichedProducts(),
        api.listEnrichedStockAlerts(),
      ]);
      setProducts(productData);
      setAlerts(alertData);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("inventoryEnrichment.error.load"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const text = query.toLowerCase().trim();
    setPage(1);
    if (!text) return products;
    return products.filter((p) =>
      [p.sku, p.name, p.manufacturer, p.oemModel].filter(Boolean).join(" ").toLowerCase().includes(text),
    );
  }, [products, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = paginateItems(filtered, page, PAGE_SIZE);

  function startEdit(p: EnrichedProduct) {
    setEditingId(p.id);
    setEditForm({
      manufacturer: p.manufacturer ?? "",
      oemModel: p.oemModel ?? "",
      leadTimeDays: p.leadTimeDays != null ? String(p.leadTimeDays) : "",
    });
  }

  async function saveEdit(productId: string) {
    setSaving(true);
    try {
      await api.updateProductEnrichment(productId, {
        manufacturer: editForm.manufacturer || undefined,
        oemModel: editForm.oemModel || undefined,
        leadTimeDays: editForm.leadTimeDays ? Number(editForm.leadTimeDays) : undefined,
      });
      setEditingId(null);
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label={t("inventoryEnrichment.loading")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="inventory.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("inventoryEnrichment.title")}
          subtitle={t("inventoryEnrichment.subtitle")}
          actions={
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("inventoryEnrichment.searchPlaceholder")}
            />
          }
        />

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("inventoryEnrichment.title")}</CardTitle>
              <span className="text-muted-foreground text-sm">
                {t("inventoryEnrichment.rowsCount", { count: filtered.length })}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>{t("dashboard.product")}</TableHead>
                  <TableHead>{t("inventoryEnrichment.manufacturer")}</TableHead>
                  <TableHead>{t("inventoryEnrichment.oemModel")}</TableHead>
                  <TableHead>{t("inventoryEnrichment.leadTimeDays")}</TableHead>
                  <TableHead>{t("inventoryEnrichment.margin")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((p) =>
                  editingId === p.id ? (
                    <TableRow key={p.id}>
                      <TableCell>{p.sku}</TableCell>
                      <TableCell>{p.name}</TableCell>
                      <TableCell>
                        <Input
                          value={editForm.manufacturer}
                          onChange={(e) => setEditForm((prev) => ({ ...prev, manufacturer: e.target.value }))}
                          placeholder={t("inventoryEnrichment.manufacturer")}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          value={editForm.oemModel}
                          onChange={(e) => setEditForm((prev) => ({ ...prev, oemModel: e.target.value }))}
                          placeholder={t("inventoryEnrichment.oemModel")}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          value={editForm.leadTimeDays}
                          onChange={(e) => setEditForm((prev) => ({ ...prev, leadTimeDays: e.target.value }))}
                          placeholder="0"
                        />
                      </TableCell>
                      <TableCell>{t("inventoryEnrichment.noMargin")}</TableCell>
                      <TableCell className="flex gap-2">
                        <Button size="sm" disabled={saving} onClick={() => void saveEdit(p.id)}>
                          {saving ? t("inventoryEnrichment.saving") : t("inventoryEnrichment.save")}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                          {t("app.clear")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ) : (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-sm">{p.sku}</TableCell>
                      <TableCell>{p.name}</TableCell>
                      <TableCell>{p.manufacturer ?? t("app.notAvailable")}</TableCell>
                      <TableCell>{p.oemModel ?? t("app.notAvailable")}</TableCell>
                      <TableCell>
                        {p.leadTimeDays != null ? `${p.leadTimeDays}d` : t("app.notAvailable")}
                      </TableCell>
                      <TableCell>
                        {p.marginPct != null ? `${Number(p.marginPct).toFixed(1)}%` : t("inventoryEnrichment.noMargin")}
                      </TableCell>
                      <TableCell>
                        <Button size="sm" variant="outline" onClick={() => startEdit(p)}>
                          {t("inventoryEnrichment.editEnrichment")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ),
                )}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
                      {t("inventoryEnrichment.noProducts")}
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
              <CardTitle>{t("inventoryEnrichment.lowStockAlerts")}</CardTitle>
              <span className="text-muted-foreground text-sm">{alerts.length}</span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("dashboard.product")}</TableHead>
                  <TableHead>{t("dashboard.location")}</TableHead>
                  <TableHead>{t("dashboard.available")}</TableHead>
                  <TableHead>{t("dashboard.threshold")}</TableHead>
                  <TableHead>{t("inventoryEnrichment.leadTimeDays")}</TableHead>
                  <TableHead>{t("dashboard.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {alerts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      {t("inventoryEnrichment.noAlerts")}
                    </TableCell>
                  </TableRow>
                ) : (
                  alerts.map((alert) => (
                    <TableRow key={alert.id}>
                      <TableCell>
                        <div>{alert.product?.name ?? alert.productId}</div>
                        {alert.product?.manufacturer && (
                          <div className="text-xs text-muted-foreground">{alert.product.manufacturer}</div>
                        )}
                      </TableCell>
                      <TableCell>{alert.location?.name}</TableCell>
                      <TableCell>{alert.availableQuantity}</TableCell>
                      <TableCell>{alert.threshold}</TableCell>
                      <TableCell>
                        {alert.leadTimeDays != null
                          ? `${alert.leadTimeDays} ${t("inventoryEnrichment.leadTimeSuffix")}`
                          : t("app.notAvailable")}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={alert.status} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </PermissionGate>
  );
}
