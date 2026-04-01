"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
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
import { InstalledAsset } from "@/lib/types";
import { toDate } from "@/lib/utils";
import { useI18n } from "@/components/providers/i18n-provider";

export default function InstalledAssetsPage() {
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { t } = useI18n();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.listInstalledAssets();
      setAssets(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("assets.error.load", undefined, "Failed to load installed assets"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const text = query.toLowerCase().trim();
    if (!text) return assets;

    const result = assets.filter((asset) =>
      [
        asset.assetTag,
        asset.customer?.legalName,
        asset.product?.sku,
        asset.product?.name,
        asset.serialUnit?.serialNumber,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(text),
    );
    setPage(1);
    return result;
  }, [assets, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginatedAssets = paginateItems(filtered, page, PAGE_SIZE);

  if (loading) return <LoadingState label={t("assets.loading", undefined, "Loading installed assets…")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="installed_assets.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("assets.title", undefined, "Installed Assets")}
          subtitle={t(
            "assets.subtitle",
            undefined,
            "Lifecycle registry for deployed irrigation assets and timeline events.",
          )}
          actions={
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("assets.searchPlaceholder", undefined, "Search by asset tag, customer, serial")}
            />
          }
        />

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("assets.register", undefined, "Asset register")}</CardTitle>
              <span>{filtered.length}</span>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("assets.assetTag", undefined, "Asset tag")}</TableHead>
                  <TableHead>{t("dashboard.product", undefined, "Product")}</TableHead>
                  <TableHead>{t("crm.clients.customers", undefined, "Customer")}</TableHead>
                  <TableHead>{t("assets.serial", undefined, "Serial")}</TableHead>
                  <TableHead>{t("assets.installed", undefined, "Installed")}</TableHead>
                  <TableHead>{t("dashboard.status", undefined, "Status")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedAssets.map((asset) => (
                  <TableRow key={asset.id}>
                    <TableCell>{asset.assetTag}</TableCell>
                    <TableCell>{asset.product?.name || asset.productId}</TableCell>
                    <TableCell>{asset.customer?.legalName || asset.customerId}</TableCell>
                    <TableCell>{asset.serialUnit?.serialNumber || "—"}</TableCell>
                    <TableCell>{toDate(asset.installedAt)}</TableCell>
                    <TableCell>
                      <StatusBadge status={asset.status} />
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/installed-assets/${asset.id}`}>
                          {t("crm.clients.open", undefined, "Open")}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
                      {t("assets.noMatch", undefined, "No assets match the filter.")}
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
            {totalPages > 1 && (
              <div className="pt-4 border-t mt-4">
                <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PermissionGate>
  );
}
