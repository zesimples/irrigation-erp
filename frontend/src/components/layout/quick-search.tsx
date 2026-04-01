"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { InstalledAsset, PurchaseOrder, SalesOrder, WorkOrder, Customer } from "@/lib/types";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Search, Loader2 } from "lucide-react";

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
    <div className="relative w-full max-w-[600px]" role="search" aria-label="Quick search">
      <div className="relative">
        <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => {
            setOpen(true);
            void ensureIndexed();
          }}
          placeholder={t("quickSearch.placeholder")}
          aria-label={t("quickSearch.placeholder")}
          aria-expanded={open}
          aria-controls="quick-search-results"
          className="pl-9"
        />
      </div>
      {open ? (
        <Card id="quick-search-results" role="listbox" className="absolute top-[calc(100%+6px)] left-0 right-0 z-20 max-h-80 overflow-y-auto shadow-lg">
          <CardContent className="p-0">
            {loading ? (
              <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("quickSearch.indexing")}
              </div>
            ) : null}
            {!loading && filtered.length === 0 ? (
              <div className="p-4 text-sm text-muted-foreground">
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
                className="block border-b border-border last:border-0 px-4 py-3 hover:bg-muted transition-colors"
              >
                <p className="text-sm font-medium">{entry.title}</p>
                <p className="text-xs text-muted-foreground">{entry.subtitle}</p>
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
