"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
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
        label={t("sales.quotations.loadingWorkspace", undefined, "Loading sales workspace…")}
      />
    );
  }

  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission={["sales.orders.read", "sales.quotations.write"]}>
      <div className="page-grid">
        <ModuleHeader
          title={t("sales.quotations.title", undefined, "Sales · Quotations")}
          subtitle={t(
            "sales.quotations.subtitle",
            undefined,
            "Create quotations, progress approval state, and convert to confirmed sales orders.",
          )}
          actions={
            <button type="button" className="button ghost" onClick={() => void load()}>
              {t("app.refresh")}
            </button>
          }
        />

        {hasPermission("sales.quotations.write") ? (
          <section className="card">
            <div className="card-header">
              <h2>{t("sales.quotations.composer", undefined, "Quotation composer")}</h2>
            </div>
            <form className="form-grid" onSubmit={createQuotation}>
              <div className="three-col-grid">
                <label>
                  {t("crm.clients.customers", undefined, "Customer")}
                  <select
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
                  <input
                    type="date"
                    value={draft.validUntil}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, validUntil: event.target.value }))
                    }
                  />
                </label>
              </div>

              <div className="two-col-grid">
                <label>
                  {t("sales.quotations.bundleTemplate", undefined, "Quote bundle template")}
                  <select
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
                <div className="row-actions">
                  <button
                    type="button"
                    className="button"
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
                  </button>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t("dashboard.product", undefined, "Product")}</th>
                      <th>{t("sales.order.qty", undefined, "Qty")}</th>
                      <th>{t("sales.quotations.unitPrice", undefined, "Unit price")}</th>
                      <th>{t("sales.quotations.taxPct", undefined, "Tax %")}</th>
                      <th>{t("sales.quotations.discountPct", undefined, "Discount %")}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.items.map((item, index) => (
                      <tr key={`line-${index}`}>
                        <td>
                          <select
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
                        </td>
                        <td>
                          <input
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
                        </td>
                        <td>
                          <input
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
                        </td>
                        <td>
                          <input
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
                        </td>
                        <td>
                          <input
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
                        </td>
                        <td>
                          <div className="row-actions compact">
                            <button
                              type="button"
                              className="button small"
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
                              Duplicate
                            </button>
                            <button
                              type="button"
                              className="button small ghost"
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
                              {t("app.remove")}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="row-actions">
                <button
                  type="button"
                  className="button ghost"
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
                  {t("sales.quotations.addLine", undefined, "Add line")}
                </button>

                <button type="submit" className="button primary" disabled={creating}>
                  {creating
                    ? t("sales.quotations.creating", undefined, "Creating quotation…")
                    : t("sales.quotations.createQuotation", undefined, "Create quotation")}
                </button>
              </div>
            </form>
          </section>
        ) : null}

        <section className="card">
          <div className="card-header">
            <h2>{t("sales.quotations.workflowTitle", undefined, "Quotation workflow (this session)")}</h2>
            <span>{t("sales.quotations.tracked", { count: workspaceQuotes.length }, `${workspaceQuotes.length} tracked`)}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("sales.quotations.quotation", undefined, "Quotation")}</th>
                  <th>{t("crm.clients.customers", undefined, "Customer")}</th>
                  <th>{t("dashboard.status", undefined, "Status")}</th>
                  <th>{t("crm.clients.created", undefined, "Created")}</th>
                  <th>{t("purchasing.actions", undefined, "Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {workspaceQuotes.map((quote) => (
                  <tr key={quote.id}>
                    <td>{quote.quotationNumber}</td>
                    <td>{quote.customerName}</td>
                    <td>
                      <StatusBadge status={quote.status} />
                    </td>
                    <td>{toDateTime(quote.createdAt)}</td>
                    <td>
                      <div className="row-actions compact">
                        {quote.status === "DRAFT" && hasPermission("sales.quotations.write") ? (
                          <button
                            type="button"
                            className="button small"
                            disabled={busyQuoteId === quote.id}
                            onClick={() => void transitionQuotation(quote, "submit")}
                          >
                            {t("sales.quotations.submit", undefined, "Submit")}
                          </button>
                        ) : null}
                        {quote.status === "DRAFT" &&
                        hasPermission("sales.quotations.approve") &&
                        hasPermission("sales.orders.write") ? (
                          <button
                            type="button"
                            className="button small primary"
                            disabled={busyQuoteId === quote.id}
                            onClick={() => void transitionQuotation(quote, "fast-track")}
                            title="Submit + approve + convert in one action"
                          >
                            Fast-track SO
                          </button>
                        ) : null}
                        {quote.status === "SUBMITTED" && hasPermission("sales.quotations.approve") ? (
                          <button
                            type="button"
                            className="button small"
                            disabled={busyQuoteId === quote.id}
                            onClick={() => void transitionQuotation(quote, "approve")}
                          >
                            {t("sales.quotations.approve", undefined, "Approve")}
                          </button>
                        ) : null}
                        {quote.status === "APPROVED" && hasPermission("sales.orders.write") ? (
                          <button
                            type="button"
                            className="button small"
                            disabled={busyQuoteId === quote.id}
                            onClick={() => void transitionQuotation(quote, "convert")}
                          >
                            {t("sales.quotations.convert", undefined, "Convert")}
                          </button>
                        ) : null}
                        {quote.convertedOrderId ? (
                          <Link href={`/sales/orders/${quote.convertedOrderId}`} className="button small ghost">
                            {t("sales.quotations.viewSo", undefined, "View SO")}
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
                {workspaceQuotes.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="table-empty">
                      {t(
                        "sales.quotations.noSessionQuotes",
                        undefined,
                        "No quotations created in this browser session.",
                      )}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>{t("sales.orders.title", undefined, "Sales orders")}</h2>
            <span>{orders.length}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("sales.orders.order", undefined, "Order")}</th>
                  <th>{t("crm.clients.customers", undefined, "Customer")}</th>
                  <th>{t("dashboard.status", undefined, "Status")}</th>
                  <th>{t("sales.orders.totalGross", undefined, "Total gross")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.orderNumber}</td>
                    <td>{order.customer?.legalName || order.customerId}</td>
                    <td>
                      <StatusBadge status={order.status} />
                    </td>
                    <td>{toCurrency(order.totalGross, order.currency)}</td>
                    <td>
                      <Link href={`/sales/orders/${order.id}`} className="button small ghost">
                        {t("sales.orders.openDetail", undefined, "Open detail")}
                      </Link>
                    </td>
                  </tr>
                ))}
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="table-empty">
                      {t("sales.orders.none", undefined, "No sales orders yet.")}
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
