"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { DomainFilterBar } from "@/components/filters/domain-filter-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { api, apiRequest } from "@/lib/api-client";
import { InventoryBalance, SalesOrder, SerialUnit, StockAlert, StockLocation, Warehouse, Product } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";

export default function InventoryPage() {
  const [balances, setBalances] = useState<InventoryBalance[]>([]);
  const [alerts, setAlerts] = useState<StockAlert[]>([]);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [transferForm, setTransferForm] = useState({
    fromLocationId: "",
    toLocationId: "",
    productId: "",
    quantity: 1,
    notes: "",
    serialUnitIds: [] as string[],
  });
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferNonce, setTransferNonce] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : Math.random().toString(36).slice(2)
  );
  const [availableSerials, setAvailableSerials] = useState<SerialUnit[]>([]);

  const [returnForm, setReturnForm] = useState({
    serialUnitId: "",
    targetLocationId: "",
    reason: "",
  });

  const [inboundForm, setInboundForm] = useState({
    productId: "",
    warehouseId: "",
    quantity: 1,
    serialNumbers: "",
    reason: "",
  });

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [serverFilter, setServerFilter] = useState<{ filterId?: string; domain?: string }>({});
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const warehouses = useMemo(() => {
    const map = new Map<string, Warehouse>();
    balances.forEach((balance) => {
      if (balance.warehouse?.id) map.set(balance.warehouse.id, balance.warehouse);
    });
    return Array.from(map.values());
  }, [balances]);

  const products = useMemo(() => {
    const map = new Map<string, Product>();
    balances.forEach((balance) => {
      if (balance.product?.id) map.set(balance.product.id, balance.product);
    });
    return Array.from(map.values());
  }, [balances]);

  const selectedTransferProduct = useMemo(
    () => products.find((p) => p.id === transferForm.productId) ?? null,
    [products, transferForm.productId],
  );

  const filteredBalances = useMemo(() => {
    const text = query.toLowerCase().trim();
    if (!text) return balances;
    return balances.filter((balance) =>
      [
        balance.product?.sku,
        balance.product?.name,
        balance.location?.code,
        balance.location?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(text),
    );
  }, [balances, query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [balanceData, alertData, locationData, orderData] = await Promise.all([
        api.listBalances(serverFilter),
        api.listAlerts(),
        api.listLocations(),
        api.listSalesOrders().catch(() => []),
      ]);
      setBalances(balanceData);
      setAlerts(alertData);
      setLocations(locationData);
      setOrders(orderData);
      setTransferForm((prev) => ({
        ...prev,
        fromLocationId: prev.fromLocationId || locationData[0]?.id || "",
        toLocationId: prev.toLocationId || locationData[1]?.id || locationData[0]?.id || "",
        productId: prev.productId || balanceData[0]?.product.id || "",
      }));
      setReturnForm((prev) => ({
        ...prev,
        targetLocationId: prev.targetLocationId || locationData[0]?.id || "",
      }));
      setInboundForm((prev) => ({
        ...prev,
        productId: prev.productId || balanceData[0]?.product.id || "",
        warehouseId: prev.warehouseId || balanceData[0]?.warehouse?.id || "",
      }));
      setSelectedOrderId((prev) => prev || orderData[0]?.id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("inventory.error.load", undefined, "Failed to load inventory workspace"));
    } finally {
      setLoading(false);
    }
  }, [serverFilter, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedOrderId) {
      setSelectedOrder(null);
      return;
    }

    api
      .getSalesOrder(selectedOrderId)
      .then((order) => setSelectedOrder(order))
      .catch(() => setSelectedOrder(null));
  }, [selectedOrderId]);

  useEffect(() => {
    if (!selectedTransferProduct?.requiresSerial || !transferForm.fromLocationId || !transferForm.productId) {
      setAvailableSerials([]);
      setTransferForm((prev) => ({ ...prev, serialUnitIds: [] }));
      return;
    }
    api
      .listSerialUnits(transferForm.fromLocationId, transferForm.productId)
      .then((serials) => setAvailableSerials(serials))
      .catch(() => setAvailableSerials([]));
  }, [selectedTransferProduct, transferForm.fromLocationId, transferForm.productId]);

  if (loading) {
    return <LoadingState label={t("inventory.loading", undefined, "Loading inventory balances and traces…")} />;
  }
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="inventory.stock.read">
      <div className="page-grid">
        <ModuleHeader
          title={t("inventory.title")}
          subtitle={t("inventory.subtitle")}
          actions={
            <input
              className="input"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("inventory.searchPlaceholder", undefined, "Filter by SKU / product / location")}
            />
          }
        />

        <DomainFilterBar
          moduleKey="inventory"
          entityType="INVENTORY_BALANCE"
          onApply={(payload) => setServerFilter(payload)}
        />

        <section className="card">
          <div className="card-header">
            <h2>{t("inventory.balances", undefined, "Inventory balances")}</h2>
            <span>{t("inventory.rowsCount", { count: filteredBalances.length }, `${filteredBalances.length} rows`)}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("dashboard.location", undefined, "Location")}</th>
                  <th>SKU</th>
                  <th>{t("dashboard.product", undefined, "Product")}</th>
                  <th>{t("inventory.onHand", undefined, "On hand")}</th>
                  <th>{t("status.RESERVED")}</th>
                  <th>{t("dashboard.available", undefined, "Available")}</th>
                  <th>{t("inventory.updated", undefined, "Updated")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredBalances.map((balance) => (
                  <tr key={balance.id}>
                    <td>
                      {balance.location?.code} · {balance.location?.name}
                    </td>
                    <td>{balance.product.sku}</td>
                    <td>{balance.product.name}</td>
                    <td>{balance.quantityOnHand}</td>
                    <td>{balance.quantityReserved}</td>
                    <td>{balance.quantityOnHand - balance.quantityReserved}</td>
                    <td>{toDateTime(balance.updatedAt)}</td>
                  </tr>
                ))}
                {filteredBalances.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-empty">
                      {t("inventory.noBalances", undefined, "No balances matching current filter.")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>{t("dashboard.lowStockAlerts")}</h2>
            <span>{alerts.length}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("dashboard.product", undefined, "Product")}</th>
                  <th>{t("dashboard.location", undefined, "Location")}</th>
                  <th>{t("dashboard.available", undefined, "Available")}</th>
                  <th>{t("dashboard.threshold", undefined, "Threshold")}</th>
                  <th>{t("dashboard.status", undefined, "Status")}</th>
                  <th>{t("dashboard.action", undefined, "Action")}</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert) => (
                  <tr key={alert.id}>
                    <td>{alert.product?.name ?? alert.productId}</td>
                    <td>{alert.location?.name ?? alert.locationId}</td>
                    <td>{alert.availableQuantity}</td>
                    <td>{alert.threshold}</td>
                    <td>
                      <StatusBadge status={alert.status} />
                    </td>
                    <td>
                      {hasPermission("inventory.alerts.ack") && alert.status === "OPEN" ? (
                        <button
                          type="button"
                          className="button small"
                          disabled={busyAction === alert.id}
                          onClick={async () => {
                            setBusyAction(alert.id);
                            try {
                              await apiRequest(`inventory/alerts/${alert.id}/ack`, {
                                method: "POST",
                                body: JSON.stringify({
                                  note: t("inventory.alert.handledFromConsole", undefined, "Handled from inventory console"),
                                }),
                              });
                              await load();
                            } finally {
                              setBusyAction(null);
                            }
                          }}
                        >
                          {t("dashboard.acknowledge", undefined, "Ack")}
                        </button>
                      ) : (
                        <span>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="two-col-grid">
          <article className="card">
            <div className="card-header">
              <h2>{t("inventory.serialTraceByOrder", undefined, "Serial trace by sales order")}</h2>
            </div>
            <div className="form-grid">
              <label>
                {t("quickSearch.salesOrder", undefined, "Sales order")}
                <select
                  value={selectedOrderId}
                  onChange={(event) => setSelectedOrderId(event.target.value)}
                >
                  <option value="">{t("inventory.selectOrder", undefined, "Select order")}</option>
                  {orders.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.orderNumber} · {translateCode(t, "status", order.status, order.status)}
                    </option>
                  ))}
                </select>
              </label>

              {selectedOrder ? (
                <div className="trace-card">
                  <header>
                    <strong>{selectedOrder.orderNumber}</strong>
                    <StatusBadge status={selectedOrder.status} />
                  </header>
                  <ul>
                    {(selectedOrder.reservations ?? []).flatMap((reservation) =>
                      reservation.lines.map((line) => (
                        <li key={line.id}>
                          {line.product?.sku ?? line.productId} · {t("sales.order.qty", undefined, "qty")} {line.quantity}
                          {line.serialUnit?.serialNumber
                            ? ` · ${t("sales.order.serial", undefined, "serial")} ${line.serialUnit.serialNumber}`
                            : ""}
                        </li>
                      )),
                    )}
                  </ul>
                </div>
              ) : (
                <div className="state-card">{t("inventory.noOrderSelected", undefined, "No order selected.")}</div>
              )}
            </div>
          </article>

          <article className="card">
            <div className="card-header">
              <h2>{t("inventory.stockTransfer", undefined, "Stock transfer")}</h2>
            </div>
            {hasPermission("inventory.transfers.write") ? (
              <form
                className="form-grid"
                onSubmit={async (event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  setBusyAction("transfer");
                  setTransferError(null);
                  const isSerial = selectedTransferProduct?.requiresSerial ?? false;
                  const qty = isSerial ? transferForm.serialUnitIds.length : Number(transferForm.quantity);
                  try {
                    await apiRequest("inventory/transfers", {
                      method: "POST",
                      body: JSON.stringify({
                        fromLocationId: transferForm.fromLocationId,
                        toLocationId: transferForm.toLocationId,
                        notes: transferForm.notes || undefined,
                        lines: [
                          {
                            productId: transferForm.productId,
                            quantity: qty,
                            ...(isSerial ? { serialUnitIds: transferForm.serialUnitIds } : {}),
                          },
                        ],
                      }),
                      headers: {
                        "idempotency-key": `transfer-${transferNonce}`,
                      },
                    });
                    setTransferNonce(
                      typeof crypto !== "undefined" ? crypto.randomUUID() : Math.random().toString(36).slice(2)
                    );
                    setTransferForm((prev) => ({ ...prev, serialUnitIds: [] }));
                    await load();
                  } catch (err) {
                    setTransferError(err instanceof Error ? err.message : "Transfer failed");
                    setTransferNonce(
                      typeof crypto !== "undefined" ? crypto.randomUUID() : Math.random().toString(36).slice(2)
                    );
                  } finally {
                    setBusyAction(null);
                  }
                }}
              >
                <label>
                  {t("inventory.from", undefined, "From")}
                  <select
                    value={transferForm.fromLocationId}
                    onChange={(event) =>
                      setTransferForm((prev) => ({ ...prev, fromLocationId: event.target.value }))
                    }
                  >
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.code} · {location.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("inventory.to", undefined, "To")}
                  <select
                    value={transferForm.toLocationId}
                    onChange={(event) =>
                      setTransferForm((prev) => ({ ...prev, toLocationId: event.target.value }))
                    }
                  >
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.code} · {location.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("dashboard.product", undefined, "Product")}
                  <select
                    value={transferForm.productId}
                    onChange={(event) =>
                      setTransferForm((prev) => ({ ...prev, productId: event.target.value }))
                    }
                  >
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.sku} · {product.name}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedTransferProduct?.requiresSerial ? (
                  <div className="field-group">
                    <div className="field-label-row">
                      <span className="field-label">{t("inventory.serialUnits", undefined, "Serial units")}</span>
                      {availableSerials.length > 0 && (
                        <span className="muted">
                          {transferForm.serialUnitIds.length}/{availableSerials.length} {t("inventory.selected", undefined, "selected")}
                        </span>
                      )}
                    </div>
                    <div className="checkbox-list">
                      {availableSerials.length === 0 ? (
                        <span className="muted">{t("inventory.noSerialsAtLocation", undefined, "No serial units available at this location")}</span>
                      ) : (
                        availableSerials.map((serial) => {
                          const checked = transferForm.serialUnitIds.includes(serial.id);
                          return (
                            <label key={serial.id} className={`checkbox-item${checked ? " checkbox-item--checked" : ""}`}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(event) => {
                                  setTransferForm((prev) => ({
                                    ...prev,
                                    serialUnitIds: event.target.checked
                                      ? [...prev.serialUnitIds, serial.id]
                                      : prev.serialUnitIds.filter((id) => id !== serial.id),
                                  }));
                                }}
                              />
                              <span className="checkbox-item__serial">{serial.serialNumber}</span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : (
                  <label>
                    {t("inventory.quantity", undefined, "Quantity")}
                    <input
                      type="number"
                      min={1}
                      value={transferForm.quantity}
                      onChange={(event) =>
                        setTransferForm((prev) => ({ ...prev, quantity: Number(event.target.value || 1) }))
                      }
                    />
                  </label>
                )}
                <label>
                  {t("crm.clients.notes", undefined, "Notes")}
                  <input
                    value={transferForm.notes}
                    onChange={(event) =>
                      setTransferForm((prev) => ({ ...prev, notes: event.target.value }))
                    }
                  />
                </label>
                {transferError && <p className="error-text">{transferError}</p>}
                <button
                  type="submit"
                  className="button primary"
                  disabled={
                    busyAction === "transfer" ||
                    (selectedTransferProduct?.requiresSerial === true && transferForm.serialUnitIds.length === 0)
                  }
                >
                  {busyAction === "transfer"
                    ? t("inventory.transferring", undefined, "Transferring…")
                    : t("inventory.createTransfer", undefined, "Create transfer")}
                </button>
              </form>
            ) : (
              <div className="state-card">{t("inventory.noTransferPermission", undefined, "No transfer permission.")}</div>
            )}
          </article>
        </section>

        <section className="two-col-grid">
          <article className="card">
            <div className="card-header">
              <h2>{t("inventory.inboundAdjustment", undefined, "Inbound stock adjustment")}</h2>
            </div>
            {hasPermission("inventory.stock.write") ? (
              <form
                className="form-grid"
                onSubmit={async (event) => {
                  event.preventDefault();
                  setBusyAction("inbound");
                  try {
                    await apiRequest("inventory/stock/adjust-inbound", {
                      method: "POST",
                      body: JSON.stringify({
                        productId: inboundForm.productId,
                        warehouseId: inboundForm.warehouseId,
                        quantity: Number(inboundForm.quantity),
                        reason: inboundForm.reason || undefined,
                        serialNumbers: inboundForm.serialNumbers
                          ? inboundForm.serialNumbers
                              .split(",")
                              .map((value) => value.trim())
                              .filter(Boolean)
                          : undefined,
                      }),
                    });
                    await load();
                  } finally {
                    setBusyAction(null);
                  }
                }}
              >
                <label>
                  {t("dashboard.product", undefined, "Product")}
                  <select
                    value={inboundForm.productId}
                    onChange={(event) =>
                      setInboundForm((prev) => ({ ...prev, productId: event.target.value }))
                    }
                  >
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.sku} · {product.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("inventory.warehouse", undefined, "Warehouse")}
                  <select
                    value={inboundForm.warehouseId}
                    onChange={(event) =>
                      setInboundForm((prev) => ({ ...prev, warehouseId: event.target.value }))
                    }
                  >
                    {warehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.code} · {warehouse.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("inventory.serialNumbersComma", undefined, "Serial numbers (comma separated)")}
                  <input
                    value={inboundForm.serialNumbers}
                    onChange={(event) => {
                      const raw = event.target.value;
                      const parsed = raw.split(",").map((s) => s.trim()).filter(Boolean);
                      setInboundForm((prev) => ({
                        ...prev,
                        serialNumbers: raw,
                        quantity: parsed.length > 0 ? parsed.length : prev.quantity,
                      }));
                    }}
                  />
                </label>
                <label>
                  {t("inventory.quantity", undefined, "Quantity")}
                  <input
                    type="number"
                    min={1}
                    value={inboundForm.quantity}
                    onChange={(event) =>
                      setInboundForm((prev) => ({ ...prev, quantity: Number(event.target.value || 1) }))
                    }
                    readOnly={inboundForm.serialNumbers.trim().length > 0}
                    title={inboundForm.serialNumbers.trim().length > 0 ? t("inventory.quantityDerivedFromSerials", undefined, "Quantity is set by the number of serial numbers") : undefined}
                  />
                </label>
                <label>
                  {t("inventory.reason", undefined, "Reason")}
                  <input
                    value={inboundForm.reason}
                    onChange={(event) =>
                      setInboundForm((prev) => ({ ...prev, reason: event.target.value }))
                    }
                  />
                </label>
                <button type="submit" className="button primary" disabled={busyAction === "inbound"}>
                  {busyAction === "inbound"
                    ? t("inventory.adjusting", undefined, "Adjusting…")
                    : t("inventory.adjustInbound", undefined, "Adjust inbound")}
                </button>
              </form>
            ) : (
              <div className="state-card">{t("inventory.noStockWritePermission", undefined, "No stock write permission.")}</div>
            )}
          </article>

          <article className="card">
            <div className="card-header">
              <h2>{t("inventory.serialReturn", undefined, "Serial return")}</h2>
            </div>
            {hasPermission("inventory.serials.return") ? (
              <form
                className="form-grid"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (!returnForm.serialUnitId) return;
                  setBusyAction("return");
                  try {
                    await apiRequest(`inventory/serials/${returnForm.serialUnitId}/return`, {
                      method: "POST",
                      body: JSON.stringify({
                        targetLocationId: returnForm.targetLocationId,
                        reason: returnForm.reason || undefined,
                      }),
                    });
                    setReturnForm((prev) => ({ ...prev, serialUnitId: "", reason: "" }));
                    await load();
                  } finally {
                    setBusyAction(null);
                  }
                }}
              >
                <label>
                  {t("inventory.serialUnitId", undefined, "Serial unit ID")}
                  <input
                    placeholder={t("inventory.serialTraceUuid", undefined, "UUID from serial trace")}
                    value={returnForm.serialUnitId}
                    onChange={(event) =>
                      setReturnForm((prev) => ({ ...prev, serialUnitId: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("inventory.targetLocation", undefined, "Target location")}
                  <select
                    value={returnForm.targetLocationId}
                    onChange={(event) =>
                      setReturnForm((prev) => ({ ...prev, targetLocationId: event.target.value }))
                    }
                  >
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.code} · {location.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("inventory.reason", undefined, "Reason")}
                  <input
                    value={returnForm.reason}
                    onChange={(event) =>
                      setReturnForm((prev) => ({ ...prev, reason: event.target.value }))
                    }
                  />
                </label>
                <button type="submit" className="button primary" disabled={busyAction === "return"}>
                  {busyAction === "return"
                    ? t("inventory.returning", undefined, "Returning…")
                    : t("inventory.returnSerial", undefined, "Return serial")}
                </button>
              </form>
            ) : (
              <div className="state-card">{t("inventory.noSerialReturnPermission", undefined, "No serial return permission.")}</div>
            )}
          </article>
        </section>
      </div>
    </PermissionGate>
  );
}
