"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { api } from "@/lib/api-client";
import { InstalledAsset } from "@/lib/types";
import { toDate } from "@/lib/utils";
import { useI18n } from "@/components/providers/i18n-provider";

export default function InstalledAssetsPage() {
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [query, setQuery] = useState("");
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

    return assets.filter((asset) =>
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
  }, [assets, query]);

  if (loading) return <LoadingState label={t("assets.loading", undefined, "Loading installed assets…")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="installed_assets.read">
      <div className="page-grid">
        <ModuleHeader
          title={t("assets.title", undefined, "Installed Assets")}
          subtitle={t(
            "assets.subtitle",
            undefined,
            "Lifecycle registry for deployed irrigation assets and timeline events.",
          )}
          actions={
            <input
              className="input"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("assets.searchPlaceholder", undefined, "Search by asset tag, customer, serial")}
            />
          }
        />

        <section className="card">
          <div className="card-header">
            <h2>{t("assets.register", undefined, "Asset register")}</h2>
            <span>{filtered.length}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("assets.assetTag", undefined, "Asset tag")}</th>
                  <th>{t("dashboard.product", undefined, "Product")}</th>
                  <th>{t("crm.clients.customers", undefined, "Customer")}</th>
                  <th>{t("assets.serial", undefined, "Serial")}</th>
                  <th>{t("assets.installed", undefined, "Installed")}</th>
                  <th>{t("dashboard.status", undefined, "Status")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((asset) => (
                  <tr key={asset.id}>
                    <td>{asset.assetTag}</td>
                    <td>{asset.product?.name || asset.productId}</td>
                    <td>{asset.customer?.legalName || asset.customerId}</td>
                    <td>{asset.serialUnit?.serialNumber || "—"}</td>
                    <td>{toDate(asset.installedAt)}</td>
                    <td>
                      <StatusBadge status={asset.status} />
                    </td>
                    <td>
                      <Link href={`/installed-assets/${asset.id}`} className="button small ghost">
                        {t("crm.clients.open", undefined, "Open")}
                      </Link>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-empty">
                      {t("assets.noMatch", undefined, "No assets match the filter.")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PermissionGate>
  );
}
