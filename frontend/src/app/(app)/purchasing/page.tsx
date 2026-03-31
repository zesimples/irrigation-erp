"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { api, apiRequest } from "@/lib/api-client";
import {
  InventoryBalance,
  Product,
  PurchaseOrder,
  ReorderRecommendation,
  Supplier,
  Warehouse,
} from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";

interface PoLineDraft {
  productId: string;
  quantityOrdered: number;
  unitCost: number;
}

export default function PurchasingPage() {
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [createdSuppliers, setCreatedSuppliers] = useState<Supplier[]>([]);
  const [recommendations, setRecommendations] = useState<ReorderRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const [supplierForm, setSupplierForm] = useState({
    code: "",
    name: "",
    email: "",
    phone: "",
  });

  const [poForm, setPoForm] = useState({
    supplierId: "",
    warehouseId: "",
    lines: [
      {
        productId: "",
        quantityOrdered: 1,
        unitCost: 100,
      } as PoLineDraft,
    ],
  });

  const [selectedPoId, setSelectedPoId] = useState("");
  const [receiveQuantities, setReceiveQuantities] = useState<Record<string, number>>({});
  const [serialDraft, setSerialDraft] = useState<Record<string, string>>({});

  const supplierOptions = useMemo(() => {
    const map = new Map<string, Supplier>();
    purchaseOrders.forEach((po) => {
      if (po.supplier?.id) map.set(po.supplier.id, po.supplier);
    });
    createdSuppliers.forEach((supplier) => map.set(supplier.id, supplier));
    return Array.from(map.values());
  }, [purchaseOrders, createdSuppliers]);

  const selectedPo = useMemo(
    () => purchaseOrders.find((po) => po.id === selectedPoId),
    [purchaseOrders, selectedPoId],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [poData, balanceData, recommendationData] = await Promise.all([
        api.listPurchaseOrders(),
        api.listBalances().catch(() => []),
        api.listReorderRecommendations().catch(() => []),
      ]);

      const productMap = new Map<string, Product>();
      const warehouseMap = new Map<string, Warehouse>();

      (balanceData as InventoryBalance[]).forEach((balance) => {
        if (balance.product?.id) productMap.set(balance.product.id, balance.product);
        if (balance.warehouse?.id) warehouseMap.set(balance.warehouse.id, balance.warehouse);
      });

      setPurchaseOrders(poData);
      setProducts(Array.from(productMap.values()));
      setWarehouses(Array.from(warehouseMap.values()));
      setRecommendations(recommendationData);

      setPoForm((prev) => ({
        ...prev,
        supplierId: prev.supplierId || poData[0]?.supplierId || createdSuppliers[0]?.id || "",
        warehouseId: prev.warehouseId || balanceData[0]?.warehouse?.id || "",
        lines: prev.lines.map((line) => ({
          ...line,
          productId: line.productId || balanceData[0]?.product?.id || "",
        })),
      }));

      setSelectedPoId((prev) => prev || poData[0]?.id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("purchasing.error.load", undefined, "Failed to load purchasing module"));
    } finally {
      setLoading(false);
    }
  }, [createdSuppliers, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState label={t("purchasing.loading", undefined, "Loading purchasing workspace…")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="purchasing.purchase_orders.read">
      <div className="page-grid">
        <ModuleHeader
          title={t("purchasing.title")}
          subtitle={t("purchasing.subtitle")}
          actions={
            <button type="button" className="button ghost" onClick={() => void load()}>
              {t("app.refresh")}
            </button>
          }
        />

        <section className="card">
          <div className="card-header">
            <h2>{t("purchasing.reorderRecommendations", undefined, "Predictive reorder recommendations")}</h2>
            <span>{recommendations.length}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("dashboard.product", undefined, "Product")}</th>
                  <th>{t("dashboard.location", undefined, "Location")}</th>
                  <th>{t("dashboard.available", undefined, "Available")}</th>
                  <th>{t("purchasing.recommended", undefined, "Recommended")}</th>
                  <th>{t("purchasing.confidence", undefined, "Confidence")}</th>
                  <th>{t("purchasing.rationale", undefined, "Rationale")}</th>
                </tr>
              </thead>
              <tbody>
                {recommendations.map((recommendation) => (
                  <tr key={`${recommendation.productId}-${recommendation.locationId}`}>
                    <td>{recommendation.product?.name ?? recommendation.productId}</td>
                    <td>{recommendation.location?.name ?? recommendation.locationId}</td>
                    <td>{recommendation.available}</td>
                    <td>
                      <strong>{recommendation.recommendedQuantity}</strong>
                    </td>
                    <td>{Math.round(recommendation.confidenceScore * 100)}%</td>
                    <td>{recommendation.rationale}</td>
                  </tr>
                ))}
                {recommendations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-empty">
                      {t("purchasing.noReorderSignal", undefined, "No reorder recommendation signal right now.")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>{t("purchasing.purchaseOrders", undefined, "Purchase orders")}</h2>
            <span>{purchaseOrders.length}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("purchasing.purchaseOrder", undefined, "Purchase Order")}</th>
                  <th>{t("purchasing.supplier", undefined, "Supplier")}</th>
                  <th>{t("inventory.warehouse", undefined, "Warehouse")}</th>
                  <th>{t("dashboard.status", undefined, "Status")}</th>
                  <th>{t("crm.clients.created", undefined, "Created")}</th>
                  <th>{t("purchasing.actions", undefined, "Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {purchaseOrders.map((po) => (
                  <tr key={po.id}>
                    <td>{po.poNumber}</td>
                    <td>{po.supplier?.name || po.supplierId}</td>
                    <td>{po.warehouse?.name || po.warehouseId}</td>
                    <td>
                      <StatusBadge status={po.status} />
                    </td>
                    <td>{toDateTime(po.createdAt)}</td>
                    <td>
                      <div className="row-actions compact">
                        {hasPermission("purchasing.purchase_orders.write") && po.status === "DRAFT" ? (
                          <button
                            type="button"
                            className="button small"
                            disabled={busy === `issue-${po.id}`}
                            onClick={async () => {
                              setBusy(`issue-${po.id}`);
                              try {
                                await apiRequest(`purchasing/purchase-orders/${po.id}/issue`, {
                                  method: "POST",
                                });
                                await load();
                              } finally {
                                setBusy(null);
                              }
                            }}
                          >
                            {t("purchasing.issue", undefined, "Issue")}
                          </button>
                        ) : null}
                        {hasPermission("purchasing.purchase_orders.write") &&
                          ["DRAFT", "ISSUED", "PARTIALLY_RECEIVED"].includes(po.status) ? (
                            <button
                              type="button"
                              className="button small ghost danger"
                              disabled={busy === `cancel-${po.id}`}
                              onClick={async () => {
                                if (!confirm(t("purchasing.confirmCancel", undefined, "Cancel this purchase order?"))) return;
                                setBusy(`cancel-${po.id}`);
                                try {
                                  await api.cancelPurchaseOrder(po.id);
                                  await load();
                                } finally {
                                  setBusy(null);
                                }
                              }}
                            >
                              {t("purchasing.cancel", undefined, "Cancel")}
                            </button>
                          ) : null}
                        <button
                          type="button"
                          className="button small ghost"
                          onClick={() => setSelectedPoId(po.id)}
                        >
                          {t("purchasing.receivePanel", undefined, "Receive panel")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="two-col-grid">
          {hasPermission("purchasing.suppliers.write") ? (
            <article className="card">
              <div className="card-header">
                <h2>{t("purchasing.createSupplier", undefined, "Create supplier")}</h2>
              </div>
              <form
                className="form-grid"
                onSubmit={async (event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  setBusy("create-supplier");
                  try {
                    const supplier = await apiRequest<Supplier>("purchasing/suppliers", {
                      method: "POST",
                      body: JSON.stringify({
                        code: supplierForm.code,
                        name: supplierForm.name,
                        email: supplierForm.email || undefined,
                        phone: supplierForm.phone || undefined,
                      }),
                    });
                    setCreatedSuppliers((prev) => [supplier, ...prev]);
                    setPoForm((prev) => ({ ...prev, supplierId: supplier.id }));
                    await load();
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                <label>
                  {t("purchasing.supplierCode", undefined, "Supplier code")}
                  <input
                    value={supplierForm.code}
                    onChange={(event) =>
                      setSupplierForm((prev) => ({ ...prev, code: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("crm.detail.name", undefined, "Name")}
                  <input
                    value={supplierForm.name}
                    onChange={(event) =>
                      setSupplierForm((prev) => ({ ...prev, name: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("auth.email")}
                  <input
                    type="email"
                    value={supplierForm.email}
                    onChange={(event) =>
                      setSupplierForm((prev) => ({ ...prev, email: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("crm.clients.phone", undefined, "Phone")}
                  <input
                    value={supplierForm.phone}
                    onChange={(event) =>
                      setSupplierForm((prev) => ({ ...prev, phone: event.target.value }))
                    }
                  />
                </label>
                <button type="submit" className="button primary" disabled={busy === "create-supplier"}>
                  {busy === "create-supplier"
                    ? t("crm.clients.creating", undefined, "Creating…")
                    : t("purchasing.createSupplier", undefined, "Create supplier")}
                </button>
              </form>
            </article>
          ) : null}

          {hasPermission("purchasing.purchase_orders.write") ? (
            <article className="card">
              <div className="card-header">
                <h2>{t("purchasing.createPurchaseOrder", undefined, "Create purchase order")}</h2>
              </div>
              <form
                className="form-grid"
                onSubmit={async (event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  setBusy("create-po");
                  try {
                    await apiRequest("purchasing/purchase-orders", {
                      method: "POST",
                      body: JSON.stringify({
                        supplierId: poForm.supplierId,
                        warehouseId: poForm.warehouseId,
                        items: poForm.lines.map((line) => ({
                          productId: line.productId,
                          quantityOrdered: Number(line.quantityOrdered),
                          unitCost: Number(line.unitCost),
                        })),
                      }),
                    });
                    await load();
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                <label>
                  {t("purchasing.supplier", undefined, "Supplier")}
                  <select
                    value={poForm.supplierId}
                    onChange={(event) =>
                      setPoForm((prev) => ({ ...prev, supplierId: event.target.value }))
                    }
                    required
                  >
                    <option value="">{t("purchasing.selectSupplier", undefined, "Select supplier")}</option>
                    {supplierOptions.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.code} · {supplier.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("inventory.warehouse", undefined, "Warehouse")}
                  <select
                    value={poForm.warehouseId}
                    onChange={(event) =>
                      setPoForm((prev) => ({ ...prev, warehouseId: event.target.value }))
                    }
                    required
                  >
                    <option value="">{t("purchasing.selectWarehouse", undefined, "Select warehouse")}</option>
                    {warehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.code} · {warehouse.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{t("dashboard.product", undefined, "Product")}</th>
                        <th>{t("sales.order.qty", undefined, "Qty")}</th>
                        <th>{t("purchasing.unitCost", undefined, "Unit cost")}</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {poForm.lines.map((line, index) => (
                        <tr key={`line-${index}`}>
                          <td>
                            <select
                              value={line.productId}
                              onChange={(event) =>
                                setPoForm((prev) => ({
                                  ...prev,
                                  lines: prev.lines.map((entry, lineIndex) =>
                                    lineIndex === index
                                      ? { ...entry, productId: event.target.value }
                                      : entry,
                                  ),
                                }))
                              }
                              required
                            >
                              <option value="">{t("purchasing.selectProduct", undefined, "Select product")}</option>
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
                              value={line.quantityOrdered}
                              onChange={(event) =>
                                setPoForm((prev) => ({
                                  ...prev,
                                  lines: prev.lines.map((entry, lineIndex) =>
                                    lineIndex === index
                                      ? {
                                          ...entry,
                                          quantityOrdered: Number(event.target.value || 1),
                                        }
                                      : entry,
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
                              value={line.unitCost}
                              onChange={(event) =>
                                setPoForm((prev) => ({
                                  ...prev,
                                  lines: prev.lines.map((entry, lineIndex) =>
                                    lineIndex === index
                                      ? {
                                          ...entry,
                                          unitCost: Number(event.target.value || 0),
                                        }
                                      : entry,
                                  ),
                                }))
                              }
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="button small ghost"
                              onClick={() =>
                                setPoForm((prev) => ({
                                  ...prev,
                                  lines:
                                    prev.lines.length === 1
                                      ? prev.lines
                                      : prev.lines.filter((_, i) => i !== index),
                                }))
                              }
                            >
                              {t("app.remove")}
                            </button>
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
                      setPoForm((prev) => ({
                        ...prev,
                        lines: [
                          ...prev.lines,
                          {
                            productId: products[0]?.id || "",
                            quantityOrdered: 1,
                            unitCost: 100,
                          },
                        ],
                      }))
                    }
                  >
                    {t("purchasing.addLine", undefined, "Add line")}
                  </button>
                  <button type="submit" className="button primary" disabled={busy === "create-po"}>
                    {busy === "create-po"
                      ? t("crm.clients.creating", undefined, "Creating…")
                      : t("purchasing.createPo", undefined, "Create PO")}
                  </button>
                </div>
              </form>
            </article>
          ) : null}
        </section>

        {hasPermission("purchasing.receipts.write") ? (
          <section className="card">
            <div className="card-header">
              <h2>{t("purchasing.receivePurchaseOrder", undefined, "Receive purchase order")}</h2>
            </div>
            <div className="form-grid">
              <label>
                {t("purchasing.purchaseOrder", undefined, "Purchase order")}
                <select
                  value={selectedPoId}
                  onChange={(event) => {
                    setSelectedPoId(event.target.value);
                    setReceiveQuantities({});
                    setSerialDraft({});
                  }}
                >
                  <option value="">{t("purchasing.selectPo", undefined, "Select PO")}</option>
                  {purchaseOrders.map((po) => (
                    <option key={po.id} value={po.id}>
                      {po.poNumber} · {translateCode(t, "status", po.status, po.status)}
                    </option>
                  ))}
                </select>
              </label>

              {selectedPo ? (
                <form
                  className="form-grid"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setBusy("receive");
                    try {
                      const lines = selectedPo.items
                        .map((item) => {
                          const remaining = item.quantityOrdered - item.quantityReceived;
                          const qty = Number(receiveQuantities[item.id] ?? remaining);
                          if (qty <= 0) return null;

                          const serialNumbers = serialDraft[item.id]
                            ? serialDraft[item.id]
                                .split(",")
                                .map((value) => value.trim())
                                .filter(Boolean)
                            : undefined;

                          return {
                            purchaseOrderItemId: item.id,
                            quantity: qty,
                            serialNumbers,
                          };
                        })
                        .filter((line): line is NonNullable<typeof line> => Boolean(line));

                      await apiRequest(`purchasing/purchase-orders/${selectedPo.id}/receive`, {
                        method: "POST",
                        body: JSON.stringify({ lines }),
                        headers: { "idempotency-key": `receive-${selectedPo.id}-${Date.now()}` },
                      });
                      await load();
                    } finally {
                      setBusy(null);
                    }
                  }}
                >
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{t("dashboard.product", undefined, "Product")}</th>
                          <th>{t("purchasing.ordered", undefined, "Ordered")}</th>
                          <th>{t("purchasing.received", undefined, "Received")}</th>
                          <th>{t("purchasing.remaining", undefined, "Remaining")}</th>
                          <th>{t("purchasing.receiveNow", undefined, "Receive now")}</th>
                          <th>{t("purchasing.serialNumbers", undefined, "Serial numbers")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPo.items.map((item) => {
                          const remaining = item.quantityOrdered - item.quantityReceived;
                          return (
                            <tr key={item.id}>
                              <td>{item.product?.name || item.productId}</td>
                              <td>{item.quantityOrdered}</td>
                              <td>{item.quantityReceived}</td>
                              <td>{remaining}</td>
                              <td>
                                <input
                                  type="number"
                                  min={0}
                                  max={remaining}
                                  value={receiveQuantities[item.id] ?? remaining}
                                  onChange={(event) =>
                                    setReceiveQuantities((prev) => ({
                                      ...prev,
                                      [item.id]: Number(event.target.value || 0),
                                    }))
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  placeholder={t(
                                    "purchasing.serialPlaceholder",
                                    undefined,
                                    "comma separated (serialized only)",
                                  )}
                                  value={serialDraft[item.id] ?? ""}
                                  onChange={(event) =>
                                    setSerialDraft((prev) => ({
                                      ...prev,
                                      [item.id]: event.target.value,
                                    }))
                                  }
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <button type="submit" className="button primary" disabled={busy === "receive"}>
                    {busy === "receive"
                      ? t("purchasing.receiving", undefined, "Receiving…")
                      : t("purchasing.postGoodsReceipt", undefined, "Post goods receipt")}
                  </button>
                </form>
              ) : (
                <div className="state-card">
                  {t("purchasing.selectPurchaseOrderToReceive", undefined, "Select a purchase order to receive.")}
                </div>
              )}
            </div>
          </section>
        ) : null}
      </div>
    </PermissionGate>
  );
}
