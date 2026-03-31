"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { InstalledAsset, PurchaseOrder, SalesOrder, WorkOrder, Customer } from "@/lib/types";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";

interface SearchEntry {
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export function QuickSearch() {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<SearchEntry[]>([]);

  const ensureIndexed = useCallback(async () => {
    if (entries.length > 0 || loading) return;

    setLoading(true);

    try {
      const results = await Promise.allSettled([
        api.listCustomers(),
        api.listSalesOrders(),
        api.listWorkOrders(),
        api.listInstalledAssets(),
        api.listPurchaseOrders(),
      ]);

      const nextEntries: SearchEntry[] = [];
      const [customers, orders, workOrders, assets, purchaseOrders] = results;

      if (customers.status === "fulfilled") {
        (customers.value as Customer[]).forEach((customer) => {
          nextEntries.push({
            id: `cust-${customer.id}`,
            title: customer.legalName,
            subtitle: `${t("quickSearch.customer")} · ${customer.code}`,
            href: `/crm/clients/${customer.id}`,
          });
        });
      }

      if (orders.status === "fulfilled") {
        (orders.value as SalesOrder[]).forEach((order) => {
          nextEntries.push({
            id: `so-${order.id}`,
            title: order.orderNumber,
            subtitle: `${t("quickSearch.salesOrder")} · ${translateCode(t, "status", order.status, order.status)}`,
            href: `/sales/orders/${order.id}`,
          });
        });
      }

      if (workOrders.status === "fulfilled") {
        (workOrders.value as WorkOrder[]).forEach((wo) => {
          nextEntries.push({
            id: `wo-${wo.id}`,
            title: wo.workOrderNumber,
            subtitle: `${t("quickSearch.workOrder")} · ${translateCode(t, "status", wo.status, wo.status)}`,
            href: `/field-service/work-orders/${wo.id}`,
          });
        });
      }

      if (assets.status === "fulfilled") {
        (assets.value as InstalledAsset[]).forEach((asset) => {
          nextEntries.push({
            id: `asset-${asset.id}`,
            title: asset.assetTag,
            subtitle: `${t("quickSearch.installedAsset")} · ${translateCode(t, "status", asset.status, asset.status)}`,
            href: `/installed-assets/${asset.id}`,
          });
        });
      }

      if (purchaseOrders.status === "fulfilled") {
        (purchaseOrders.value as PurchaseOrder[]).forEach((po) => {
          nextEntries.push({
            id: `po-${po.id}`,
            title: po.poNumber,
            subtitle: `${t("quickSearch.purchaseOrder")} · ${translateCode(t, "status", po.status, po.status)}`,
            href: "/purchasing",
          });
        });
      }

      setEntries(nextEntries);
    } finally {
      setLoading(false);
    }
  }, [entries.length, loading, t]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => {
          const next = !value;
          if (next) {
            void ensureIndexed();
          }
          return next;
        });
      }

      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [ensureIndexed]);

  const filtered = useMemo(() => {
    const normalized = query.toLowerCase();
    return entries
      .filter((entry) => {
        if (!normalized) return true;
        return (
          entry.title.toLowerCase().includes(normalized) ||
          entry.subtitle.toLowerCase().includes(normalized)
        );
      })
      .slice(0, 8);
  }, [query, entries]);

  return (
    <div className="quick-search">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => {
          setOpen(true);
          void ensureIndexed();
        }}
        placeholder={t("quickSearch.placeholder")}
      />
      {open ? (
        <div className="quick-search-panel">
          {loading ? <div className="quick-search-empty">{t("quickSearch.indexing")}</div> : null}
          {!loading && filtered.length === 0 ? (
            <div className="quick-search-empty">
              {t("quickSearch.noResults", { query: query || t("quickSearch.all") })}
            </div>
          ) : null}
          {filtered.map((entry) => (
            <Link
              key={entry.id}
              href={entry.href}
              onClick={() => {
                setOpen(false);
                setQuery("");
              }}
              className="quick-search-item"
            >
              <strong>{entry.title}</strong>
              <span>{entry.subtitle}</span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
