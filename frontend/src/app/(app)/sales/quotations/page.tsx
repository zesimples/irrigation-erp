"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Plus, RefreshCw, Trash2, Zap } from "lucide-react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { api, apiRequest } from "@/lib/api-client";
import {
  Customer,
  Quotation,
  QuotationWorkspace,
  SalesOrder,
  Product,
  InventoryBalance,
  QuoteBundleTemplate,
} from "@/lib/types";
import { toCurrency, toDateTime } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";

interface QuoteLineDraft {
  productId: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  discountPct: number;
}

const workspaceStorageKey = "irri_quotation_workspace";

export default function SalesQuotationsPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [bundleTemplates, setBundleTemplates] = useState<QuoteBundleTemplate[]>([]);
  const [selectedBundleId, setSelectedBundleId] = useState("");
  const [workspaceQuotes, setWorkspaceQuotes] = useState<QuotationWorkspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyQuoteId, setBusyQuoteId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const { hasPermission } = useAuth();
  const { t } = useI18n();
  const searchParams = useSearchParams();

  const [draft, setDraft] = useState({
    customerId: "",
    siteId: "",
    currency: "EUR",
    validUntil: "",
    items: [
      {
        productId: "",
        quantity: 1,
        unitPrice: 0,
        taxRate: 0,
        discountPct: 0,
      } as QuoteLineDraft,
    ],
  });


  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [customerData, balanceData, orderData, bundleData, quotationData] = await Promise.all([
        api.listCustomers(),
        api.listBalances(),
        api.listSalesOrders(),
        api.listQuoteBundles().catch(() => []),
        api.listQuotations().catch(() => [] as Quotation[]),
      ]);

      const uniqueProducts = new Map<string, Product>();
      (balanceData as InventoryBalance[]).forEach((balance) => {
        if (balance.product?.id) uniqueProducts.set(balance.product.id, balance.product);
      });

      setCustomers(customerData);
      setProducts(Array.from(uniqueProducts.values()));
      setOrders(orderData);
      setBundleTemplates(bundleData);
      setSelectedBundleId((prev) => prev || bundleData[0]?.id || "");

      setWorkspaceQuotes(
        quotationData.map((q) => ({
          id: q.id,
          quotationNumber: q.quotationNumber,
          customerId: q.customerId,
          customerName: q.customer?.legalName ?? q.customerId,
          status: q.status,
          createdAt: q.createdAt,
          convertedOrderId: q.salesOrder?.id,
        })),
      );

      const requestedCustomerId = searchParams.get("customerId") ?? "";
      const requestedExists = customerData.some((customer) => customer.id === requestedCustomerId);

      setDraft((prev) => ({
        ...prev,
        customerId:
          prev.customerId || (requestedExists ? requestedCustomerId : customerData[0]?.id) || "",
      }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("sales.quotations.error.loadWorkspace", undefined, "Unable to load sales workspace"),
      );
    } finally {
      setLoading(false);
    }
  }, [searchParams, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === draft.customerId),
    [customers, draft.customerId],
  );

  const createQuotation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreating(true);
    try {
      await apiRequest("sales/quotations", {
        method: "POST",
        body: JSON.stringify({
          customerId: draft.customerId,
          siteId: draft.siteId || undefined,
          currency: draft.currency,
          validUntil: draft.validUntil || undefined,
          items: draft.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: Number(item.unitPrice),
            taxRate: Number(item.taxRate),
            discountPct: Number(item.discountPct),
          })),
        }),
      });

      await load();
    } finally {
      setCreating(false);
    }
  };

  const transitionQuotation = async (
    quote: QuotationWorkspace,
    action: "submit" | "approve" | "convert" | "fast-track",
  ) => {
    setBusyQuoteId(quote.id);
    try {
      if (action === "fast-track") {
        await apiRequest(`sales/quotations/${quote.id}/submit`, { method: "POST" });
        await apiRequest(`sales/quotations/${quote.id}/approve`, {
          method: "POST",
          body: JSON.stringify({
            approvalNote: "Fast-track workspace approval",
          }),
        });
        const order = await apiRequest<{ id: string }>(`sales/quotations/${quote.id}/convert-to-order`, {
          method: "POST",
          body: JSON.stringify({
            conversionNote: "Fast-track workspace conversion",
          }),
        });

        setWorkspaceQuotes((prev) =>
          prev.map((entry) =>
            entry.id === quote.id
              ? { ...entry, status: "CONVERTED", convertedOrderId: order.id }
              : entry,
          ),
        );
      }

      if (action === "submit") {
        await apiRequest(`sales/quotations/${quote.id}/submit`, { method: "POST" });
        setWorkspaceQuotes((prev) =>
          prev.map((entry) =>
            entry.id === quote.id ? { ...entry, status: "SUBMITTED" } : entry,
          ),
        );
      }

      if (action === "approve") {
        await apiRequest(`sales/quotations/${quote.id}/approve`, {
          method: "POST",
          body: JSON.stringify({
            approvalNote: t(
              "sales.quotations.approvedFromWorkspace",
              undefined,
              "Approved from web quotation workspace",
            ),
          }),
        });
        setWorkspaceQuotes((prev) =>
          prev.map((entry) =>
            entry.id === quote.id ? { ...entry, status: "APPROVED" } : entry,
          ),
        );
      }

      if (action === "convert") {
        const order = await apiRequest<{ id: string }>(`sales/quotations/${quote.id}/convert-to-order`, {
          method: "POST",
          body: JSON.stringify({
            conversionNote: t(
              "sales.quotations.convertedFromWorkspace",
              undefined,
              "Converted from web quotation workspace",
            ),
          }),
        });

        setWorkspaceQuotes((prev) =>
          prev.map((entry) =>
            entry.id === quote.id
              ? { ...entry, status: "CONVERTED", convertedOrderId: order.id }
              : entry,
          ),
        );
      }

      await load();
    } finally {
      setBusyQuoteId(null);
    }
  };

  if (loading) {
    return (
      <LoadingState
        label={t("sales.quotations.loadingWorkspace", undefined, "Loading sales workspace...")}
      />
    );
  }

  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission={["sales.orders.read", "sales.quotations.write"]}>
      <div className="space-y-6">
        <ModuleHeader
          title={t("sales.quotations.title", undefined, "Sales \u00b7 Quotations")}
          subtitle={t(
            "sales.quotations.subtitle",
            undefined,
            "Create quotations, progress approval state, and convert to confirmed sales orders.",
          )}
          actions={
            <Button variant="ghost" onClick={() => void load()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              {t("app.refresh")}
            </Button>
          }
        />

        {hasPermission("sales.quotations.write") ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{t("sales.quotations.composer", undefined, "Quotation composer")}</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={createQuotation}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <label>
                    {t("crm.clients.customers", undefined, "Customer")}
                    <select
                      className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={draft.customerId}
                      onChange={(event) =>
                        setDraft((prev) => ({
                          ...prev,
                          customerId: event.target.value,
                          siteId: "",
                        }))
                      }
                      required
                    >
                      <option value="">{t("sales.quotations.selectCustomer", undefined, "Select customer")}</option>
                      {customers.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {customer.code} · {customer.legalName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    {t("crm.clients.sites", undefined, "Site")}
                    <select
                      className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={draft.siteId}
                      onChange={(event) =>
                        setDraft((prev) => ({ ...prev, siteId: event.target.value }))
                      }
                    >
                      <option value="">{t("sales.quotations.noSpecificSite", undefined, "No specific site")}</option>
                      {(selectedCustomer?.sites ?? []).map((site) => (
                        <option key={site.id} value={site.id}>
                          {site.siteCode} · {site.siteName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    {t("sales.quotations.validUntil", undefined, "Valid until")}
                    <Input
                      type="date"
                      className="mt-1"
                      value={draft.validUntil}
                      onChange={(event) =>
                        setDraft((prev) => ({ ...prev, validUntil: event.target.value }))
                      }
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label>
                    {t("sales.quotations.bundleTemplate", undefined, "Quote bundle template")}
                    <select
                      className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={selectedBundleId}
                      onChange={(event) => setSelectedBundleId(event.target.value)}
                    >
                      <option value="">{t("sales.quotations.manualLines", undefined, "Manual lines")}</option>
                      {bundleTemplates.map((bundle) => (
                        <option key={bundle.id} value={bundle.id}>
                          {bundle.code} · {bundle.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!selectedBundleId}
                      onClick={() => {
                        const bundle = bundleTemplates.find((entry) => entry.id === selectedBundleId);
                        if (!bundle) return;

                        setDraft((prev) => ({
                          ...prev,
                          currency: bundle.currency || prev.currency,
                          items: bundle.items.map((item) => ({
                            productId: item.productId,
                            quantity: item.quantity,
                            unitPrice: Number(item.unitPrice),
                            taxRate: Number(item.taxRate),
                            discountPct: Number(item.discountPct),
                          })),
                        }));
                      }}
                    >
                      {t("sales.quotations.applyBundle", undefined, "Apply bundle in 1 click")}
                    </Button>
                  </div>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("dashboard.product", undefined, "Product")}</TableHead>
                      <TableHead>{t("sales.order.qty", undefined, "Qty")}</TableHead>
                      <TableHead>{t("sales.quotations.unitPrice", undefined, "Unit price")}</TableHead>
                      <TableHead>{t("sales.quotations.taxPct", undefined, "Tax %")}</TableHead>
                      <TableHead>{t("sales.quotations.discountPct", undefined, "Discount %")}</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {draft.items.map((item, index) => (
                      <TableRow key={`line-${index}`}>
                        <TableCell>
                          <select
                            className="block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            required
                            value={item.productId}
                            onChange={(event) =>
                              setDraft((prev) => ({
                                ...prev,
                                items: prev.items.map((line, lineIndex) =>
                                  lineIndex === index
                                    ? { ...line, productId: event.target.value }
                                    : line,
                                ),
                              }))
                            }
                          >
                            <option value="">{t("sales.quotations.selectProduct", undefined, "Select product")}</option>
                            {products.map((product) => (
                              <option key={product.id} value={product.id}>
                                {product.sku} · {product.name}
                              </option>
                            ))}
                          </select>
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(event) =>
                              setDraft((prev) => ({
                                ...prev,
                                items: prev.items.map((line, lineIndex) =>
                                  lineIndex === index
                                    ? {
                                        ...line,
                                        quantity: Number(event.target.value || 1),
                                      }
                                    : line,
                                ),
                              }))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(event) =>
                              setDraft((prev) => ({
                                ...prev,
                                items: prev.items.map((line, lineIndex) =>
                                  lineIndex === index
                                    ? {
                                        ...line,
                                        unitPrice: Number(event.target.value || 0),
                                      }
                                    : line,
                                ),
                              }))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={item.taxRate}
                            onChange={(event) =>
                              setDraft((prev) => ({
                                ...prev,
                                items: prev.items.map((line, lineIndex) =>
                                  lineIndex === index
                                    ? {
                                        ...line,
                                        taxRate: Number(event.target.value || 0),
                                      }
                                    : line,
                                ),
                              }))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={item.discountPct}
                            onChange={(event) =>
                              setDraft((prev) => ({
                                ...prev,
                                items: prev.items.map((line, lineIndex) =>
                                  lineIndex === index
                                    ? {
                                        ...line,
                                        discountPct: Number(event.target.value || 0),
                                      }
                                    : line,
                                ),
                              }))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  items: [
                                    ...prev.items.slice(0, index + 1),
                                    { ...item },
                                    ...prev.items.slice(index + 1),
                                  ],
                                }))
                              }
                            >
                              <Copy className="mr-1 h-3 w-3" />
                              Duplicate
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  items:
                                    prev.items.length === 1
                                      ? prev.items
                                      : prev.items.filter((_, lineIndex) => lineIndex !== index),
                                }))
                              }
                            >
                              <Trash2 className="mr-1 h-3 w-3" />
                              {t("app.remove")}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        items: [
                          ...prev.items,
                          {
                            productId: products[0]?.id ?? "",
                            quantity: 1,
                            unitPrice: 100,
                            taxRate: 23,
                            discountPct: 0,
                          },
                        ],
                      }))
                    }
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    {t("sales.quotations.addLine", undefined, "Add line")}
                  </Button>

                  <Button type="submit" disabled={creating}>
                    {creating
                      ? t("sales.quotations.creating", undefined, "Creating quotation...")
                      : t("sales.quotations.createQuotation", undefined, "Create quotation")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("sales.quotations.workflowTitle", undefined, "Quotation workflow (this session)")}</CardTitle>
              <span className="text-muted-foreground text-sm">{t("sales.quotations.tracked", { count: workspaceQuotes.length }, `${workspaceQuotes.length} tracked`)}</span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("sales.quotations.quotation", undefined, "Quotation")}</TableHead>
                  <TableHead>{t("crm.clients.customers", undefined, "Customer")}</TableHead>
                  <TableHead>{t("dashboard.status", undefined, "Status")}</TableHead>
                  <TableHead>{t("crm.clients.created", undefined, "Created")}</TableHead>
                  <TableHead>{t("purchasing.actions", undefined, "Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workspaceQuotes.map((quote) => (
                  <TableRow key={quote.id}>
                    <TableCell>{quote.quotationNumber}</TableCell>
                    <TableCell>{quote.customerName}</TableCell>
                    <TableCell>
                      <StatusBadge status={quote.status} />
                    </TableCell>
                    <TableCell>{toDateTime(quote.createdAt)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {quote.status === "DRAFT" && hasPermission("sales.quotations.write") ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyQuoteId === quote.id}
                            onClick={() => void transitionQuotation(quote, "submit")}
                          >
                            {t("sales.quotations.submit", undefined, "Submit")}
                          </Button>
                        ) : null}
                        {quote.status === "DRAFT" &&
                        hasPermission("sales.quotations.approve") &&
                        hasPermission("sales.orders.write") ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyQuoteId === quote.id}
                            onClick={() => void transitionQuotation(quote, "fast-track")}
                            title="Submit + approve + convert in one action"
                          >
                            <Zap className="mr-1 h-3 w-3" />
                            Fast-track SO
                          </Button>
                        ) : null}
                        {quote.status === "SUBMITTED" && hasPermission("sales.quotations.approve") ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyQuoteId === quote.id}
                            onClick={() => void transitionQuotation(quote, "approve")}
                          >
                            {t("sales.quotations.approve", undefined, "Approve")}
                          </Button>
                        ) : null}
                        {quote.status === "APPROVED" && hasPermission("sales.orders.write") ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyQuoteId === quote.id}
                            onClick={() => void transitionQuotation(quote, "convert")}
                          >
                            {t("sales.quotations.convert", undefined, "Convert")}
                          </Button>
                        ) : null}
                        {quote.convertedOrderId ? (
                          <Button variant="ghost" size="sm" asChild>
                            <Link href={`/sales/orders/${quote.convertedOrderId}`}>
                              {t("sales.quotations.viewSo", undefined, "View SO")}
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {workspaceQuotes.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      {t(
                        "sales.quotations.noSessionQuotes",
                        undefined,
                        "No quotations created in this browser session.",
                      )}
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("sales.orders.title", undefined, "Sales orders")}</CardTitle>
              <span className="text-muted-foreground text-sm">{orders.length}</span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("sales.orders.order", undefined, "Order")}</TableHead>
                  <TableHead>{t("crm.clients.customers", undefined, "Customer")}</TableHead>
                  <TableHead>{t("dashboard.status", undefined, "Status")}</TableHead>
                  <TableHead>{t("sales.orders.totalGross", undefined, "Total gross")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>{order.orderNumber}</TableCell>
                    <TableCell>{order.customer?.legalName || order.customerId}</TableCell>
                    <TableCell>
                      <StatusBadge status={order.status} />
                    </TableCell>
                    <TableCell>{toCurrency(order.totalGross, order.currency)}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/sales/orders/${order.id}`}>
                          {t("sales.orders.openDetail", undefined, "Open detail")}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {orders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      {t("sales.orders.none", undefined, "No sales orders yet.")}
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </PermissionGate>
  );
}
