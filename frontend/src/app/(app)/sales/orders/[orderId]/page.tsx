"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { ActivityWidget } from "@/components/engagement/activity-widget";
import { TimelinePanel } from "@/components/engagement/timeline-panel";
import { api, apiRequest } from "@/lib/api-client";
import { SalesOrder, StockLocation } from "@/lib/types";
import { toCurrency } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";

export default function SalesOrderDetailPage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params.orderId;
  const [order, setOrder] = useState<SalesOrder | null>(null);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reserving, setReserving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orderData, locationData] = await Promise.all([
        api.getSalesOrder(orderId),
        api.listLocations().catch(() => []),
      ]);

      setOrder(orderData);
      setLocations(locationData);
      setSelectedLocationId(locationData[0]?.id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("sales.order.error.load", undefined, "Failed to load sales order"));
    } finally {
      setLoading(false);
    }
  }, [orderId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const canReserve = useMemo(
    () =>
      !!order &&
      hasPermission("inventory.reservations.write") &&
      ["CONFIRMED", "RESERVED"].includes(order.status),
    [order, hasPermission],
  );

  if (loading) return <LoadingState label={t("sales.order.loading", undefined, "Loading sales order detail…")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;
  if (!order) return <ErrorState error={t("sales.order.notFound", undefined, "Sales order not found")} />;

  return (
    <PermissionGate permission="sales.orders.read">
      <div className="page-grid">
        <ModuleHeader
          title={t("sales.order.title", { number: order.orderNumber }, `Sales Order ${order.orderNumber}`)}
          subtitle={`${order.customer?.legalName || order.customerId} · ${order.currency}`}
          actions={
            <>
              {hasPermission("sales.orders.write") &&
              ["CONFIRMED", "RESERVED", "PARTIALLY_FULFILLED"].includes(order.status) ? (
                <button
                  type="button"
                  className="button ghost danger"
                  disabled={cancelling}
                  onClick={async () => {
                    if (!confirm(t("sales.order.confirmCancel", undefined, "Cancel this order? This cannot be undone."))) return;
                    setCancelling(true);
                    try {
                      await api.cancelSalesOrder(order.id);
                      await load();
                    } finally {
                      setCancelling(false);
                    }
                  }}
                >
                  {cancelling ? t("app.cancelling", undefined, "Cancelling…") : t("sales.order.cancel", undefined, "Cancel order")}
                </button>
              ) : null}
              <Link href="/sales/quotations" className="button ghost">
                {t("sales.order.backToSales", undefined, "Back to sales")}
              </Link>
            </>
          }
        />

        <section className="two-col-grid">
          <article className="card">
            <div className="card-header">
              <h2>{t("sales.order.summary", undefined, "Order summary")}</h2>
            </div>
            <ul className="detail-list">
              <li>
                <span>{t("dashboard.status", undefined, "Status")}</span>
                <StatusBadge status={order.status} />
              </li>
              <li>
                <span>{t("sales.order.totalNet", undefined, "Total net")}</span>
                <strong>{toCurrency(order.totalNet, order.currency)}</strong>
              </li>
              <li>
                <span>{t("sales.order.totalTax", undefined, "Total tax")}</span>
                <strong>{toCurrency(order.totalTax, order.currency)}</strong>
              </li>
              <li>
                <span>{t("sales.order.totalGross", undefined, "Total gross")}</span>
                <strong>{toCurrency(order.totalGross, order.currency)}</strong>
              </li>
            </ul>
          </article>

          {canReserve ? (
            <article className="card">
              <div className="card-header">
                <h2>{t("sales.order.reserveStock", undefined, "Reserve stock")}</h2>
              </div>
              <div className="form-grid">
                <label>
                  {t("sales.order.sourceLocation", undefined, "Source location")}
                  <select
                    value={selectedLocationId}
                    onChange={(event) => setSelectedLocationId(event.target.value)}
                  >
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.code} · {location.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="button primary"
                  disabled={!selectedLocationId || reserving}
                  onClick={async () => {
                    setReserving(true);
                    try {
                      await apiRequest(`inventory/sales-orders/${order.id}/reserve`, {
                        method: "POST",
                        body: JSON.stringify({ sourceLocationId: selectedLocationId }),
                        headers: {
                          "idempotency-key": `${order.id}-${selectedLocationId}`,
                        },
                      });
                      await load();
                    } finally {
                      setReserving(false);
                    }
                  }}
                >
                  {reserving
                    ? t("sales.order.reserving", undefined, "Reserving…")
                    : t("sales.order.reserveOutstanding", undefined, "Reserve outstanding quantities")}
                </button>
              </div>
            </article>
          ) : null}
        </section>

        <section className="card">
          <div className="card-header">
            <h2>{t("sales.order.lineItems", undefined, "Line items")}</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>{t("dashboard.product", undefined, "Product")}</th>
                  <th>{t("sales.order.qtyOrdered", undefined, "Qty ordered")}</th>
                  <th>{t("sales.order.qtyReserved", undefined, "Qty reserved")}</th>
                  <th>{t("sales.order.qtyInstalled", undefined, "Qty installed")}</th>
                  <th>{t("sales.order.lineTotal", undefined, "Line total")}</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.product?.sku ?? item.productId}</td>
                    <td>{item.product?.name ?? "—"}</td>
                    <td>{item.quantityOrdered}</td>
                    <td>{item.quantityReserved}</td>
                    <td>{item.quantityInstalled}</td>
                    <td>{toCurrency(item.lineTotal, order.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>{t("sales.order.reservationTrace", undefined, "Reservation / serial trace")}</h2>
          </div>
          <div className="list-stack">
            {(order.reservations ?? []).map((reservation) => (
              <div key={reservation.id} className="trace-card">
                <header>
                  <strong>{t("sales.order.reservation", undefined, "Reservation")} {reservation.id.slice(0, 8)}</strong>
                  <StatusBadge status={reservation.status} />
                </header>
                <small>{t("sales.order.source", undefined, "Source")}: {reservation.sourceLocation?.name ?? reservation.sourceLocationId}</small>
                <ul>
                  {reservation.lines.map((line) => (
                    <li key={line.id}>
                      {line.product?.sku ?? line.productId} · {t("sales.order.qty", undefined, "qty")} {line.quantity}
                      {line.serialUnit?.serialNumber
                        ? ` · ${t("sales.order.serial", undefined, "serial")} ${line.serialUnit.serialNumber}`
                        : ""}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {(order.reservations ?? []).length === 0 ? (
              <div className="state-card">
                {t("sales.order.noReservations", undefined, "No reservation records attached to this order yet.")}
              </div>
            ) : null}
          </div>
        </section>

        <section className="two-col-grid">
          <ActivityWidget entityType="SALES_ORDER" entityId={order.id} />
          <TimelinePanel entityType="SALES_ORDER" entityId={order.id} />
        </section>
      </div>
    </PermissionGate>
  );
}
