"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Plus, Trash2 } from "lucide-react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
      <div className="space-y-6">
        <ModuleHeader
          title={t("purchasing.title")}
          subtitle={t("purchasing.subtitle")}
          actions={
            <Button variant="ghost" onClick={() => void load()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              {t("app.refresh")}
            </Button>
          }
        />

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("purchasing.reorderRecommendations", undefined, "Predictive reorder recommendations")}</CardTitle>
              <span>{recommendations.length}</span>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("dashboard.product", undefined, "Product")}</TableHead>
                  <TableHead>{t("dashboard.location", undefined, "Location")}</TableHead>
                  <TableHead>{t("dashboard.available", undefined, "Available")}</TableHead>
                  <TableHead>{t("purchasing.recommended", undefined, "Recommended")}</TableHead>
                  <TableHead>{t("purchasing.confidence", undefined, "Confidence")}</TableHead>
                  <TableHead>{t("purchasing.rationale", undefined, "Rationale")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recommendations.map((recommendation) => (
                  <TableRow key={`${recommendation.productId}-${recommendation.locationId}`}>
                    <TableCell>{recommendation.product?.name ?? recommendation.productId}</TableCell>
                    <TableCell>{recommendation.location?.name ?? recommendation.locationId}</TableCell>
                    <TableCell>{recommendation.available}</TableCell>
                    <TableCell>
                      <strong>{recommendation.recommendedQuantity}</strong>
                    </TableCell>
                    <TableCell>{Math.round(recommendation.confidenceScore * 100)}%</TableCell>
                    <TableCell>{recommendation.rationale}</TableCell>
                  </TableRow>
                ))}
                {recommendations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      {t("purchasing.noReorderSignal", undefined, "No reorder recommendation signal right now.")}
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
              <CardTitle>{t("purchasing.purchaseOrders", undefined, "Purchase orders")}</CardTitle>
              <span>{purchaseOrders.length}</span>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("purchasing.purchaseOrder", undefined, "Purchase Order")}</TableHead>
                  <TableHead>{t("purchasing.supplier", undefined, "Supplier")}</TableHead>
                  <TableHead>{t("inventory.warehouse", undefined, "Warehouse")}</TableHead>
                  <TableHead>{t("dashboard.status", undefined, "Status")}</TableHead>
                  <TableHead>{t("crm.clients.created", undefined, "Created")}</TableHead>
                  <TableHead>{t("purchasing.actions", undefined, "Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {purchaseOrders.map((po) => (
                  <TableRow key={po.id}>
                    <TableCell>{po.poNumber}</TableCell>
                    <TableCell>{po.supplier?.name || po.supplierId}</TableCell>
                    <TableCell>{po.warehouse?.name || po.warehouseId}</TableCell>
                    <TableCell>
                      <StatusBadge status={po.status} />
                    </TableCell>
                    <TableCell>{toDateTime(po.createdAt)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {hasPermission("purchasing.purchase_orders.write") && po.status === "DRAFT" ? (
                          <Button
                            variant="outline"
                            size="sm"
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
                          </Button>
                        ) : null}
                        {hasPermission("purchasing.purchase_orders.write") &&
                          ["DRAFT", "ISSUED", "PARTIALLY_RECEIVED"].includes(po.status) ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive"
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
                            </Button>
                          ) : null}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedPoId(po.id)}
                        >
                          {t("purchasing.receivePanel", undefined, "Receive panel")}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hasPermission("purchasing.suppliers.write") ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("purchasing.createSupplier", undefined, "Create supplier")}</CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                <form
                  className="space-y-4"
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
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("purchasing.supplierCode", undefined, "Supplier code")}</span>
                    <Input
                      value={supplierForm.code}
                      onChange={(event) =>
                        setSupplierForm((prev) => ({ ...prev, code: event.target.value }))
                      }
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("crm.detail.name", undefined, "Name")}</span>
                    <Input
                      value={supplierForm.name}
                      onChange={(event) =>
                        setSupplierForm((prev) => ({ ...prev, name: event.target.value }))
                      }
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("auth.email")}</span>
                    <Input
                      type="email"
                      value={supplierForm.email}
                      onChange={(event) =>
                        setSupplierForm((prev) => ({ ...prev, email: event.target.value }))
                      }
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("crm.clients.phone", undefined, "Phone")}</span>
                    <Input
                      value={supplierForm.phone}
                      onChange={(event) =>
                        setSupplierForm((prev) => ({ ...prev, phone: event.target.value }))
                      }
                    />
                  </label>
                  <Button type="submit" disabled={busy === "create-supplier"}>
                    {busy === "create-supplier"
                      ? t("crm.clients.creating", undefined, "Creating…")
                      : t("purchasing.createSupplier", undefined, "Create supplier")}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {hasPermission("purchasing.purchase_orders.write") ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("purchasing.createPurchaseOrder", undefined, "Create purchase order")}</CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                <form
                  className="space-y-4"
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
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("purchasing.supplier", undefined, "Supplier")}</span>
                    <select
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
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
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("inventory.warehouse", undefined, "Warehouse")}</span>
                    <select
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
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

                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("dashboard.product", undefined, "Product")}</TableHead>
                        <TableHead>{t("sales.order.qty", undefined, "Qty")}</TableHead>
                        <TableHead>{t("purchasing.unitCost", undefined, "Unit cost")}</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {poForm.lines.map((line, index) => (
                        <TableRow key={`line-${index}`}>
                          <TableCell>
                            <select
                              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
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
                          </TableCell>
                          <TableCell>
                            <Input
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
                          </TableCell>
                          <TableCell>
                            <Input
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
                          </TableCell>
                          <TableCell>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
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
                              <Trash2 className="h-4 w-4" />
                              {t("app.remove")}
                            </Button>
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
                      <Plus className="mr-2 h-4 w-4" />
                      {t("purchasing.addLine", undefined, "Add line")}
                    </Button>
                    <Button type="submit" disabled={busy === "create-po"}>
                      {busy === "create-po"
                        ? t("crm.clients.creating", undefined, "Creating…")
                        : t("purchasing.createPo", undefined, "Create PO")}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </section>

        {hasPermission("purchasing.receipts.write") ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("purchasing.receivePurchaseOrder", undefined, "Receive purchase order")}</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="space-y-4">
                <label className="space-y-1">
                  <span className="text-sm font-medium">{t("purchasing.purchaseOrder", undefined, "Purchase order")}</span>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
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
                    className="space-y-4"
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
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("dashboard.product", undefined, "Product")}</TableHead>
                          <TableHead>{t("purchasing.ordered", undefined, "Ordered")}</TableHead>
                          <TableHead>{t("purchasing.received", undefined, "Received")}</TableHead>
                          <TableHead>{t("purchasing.remaining", undefined, "Remaining")}</TableHead>
                          <TableHead>{t("purchasing.receiveNow", undefined, "Receive now")}</TableHead>
                          <TableHead>{t("purchasing.serialNumbers", undefined, "Serial numbers")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedPo.items.map((item) => {
                          const remaining = item.quantityOrdered - item.quantityReceived;
                          return (
                            <TableRow key={item.id}>
                              <TableCell>{item.product?.name || item.productId}</TableCell>
                              <TableCell>{item.quantityOrdered}</TableCell>
                              <TableCell>{item.quantityReceived}</TableCell>
                              <TableCell>{remaining}</TableCell>
                              <TableCell>
                                <Input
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
                              </TableCell>
                              <TableCell>
                                <Input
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
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>

                    <Button type="submit" disabled={busy === "receive"}>
                      {busy === "receive"
                        ? t("purchasing.receiving", undefined, "Receiving…")
                        : t("purchasing.postGoodsReceipt", undefined, "Post goods receipt")}
                    </Button>
                  </form>
                ) : (
                  <Card className="border-dashed">
                    <CardContent className="p-4 text-muted-foreground">
                      {t("purchasing.selectPurchaseOrderToReceive", undefined, "Select a purchase order to receive.")}
                    </CardContent>
                  </Card>
                )}
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </PermissionGate>
  );
}
