"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Ban, Package } from "lucide-react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { ActivityWidget } from "@/components/engagement/activity-widget";
import { TimelinePanel } from "@/components/engagement/timeline-panel";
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

  if (loading) return <LoadingState label={t("sales.order.loading", undefined, "Loading sales order detail...")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;
  if (!order) return <ErrorState error={t("sales.order.notFound", undefined, "Sales order not found")} />;

  return (
    <PermissionGate permission="sales.orders.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("sales.order.title", { number: order.orderNumber }, `Sales Order ${order.orderNumber}`)}
          subtitle={`${order.customer?.legalName || order.customerId} \u00b7 ${order.currency}`}
          actions={
            <>
              {hasPermission("sales.orders.write") &&
              ["CONFIRMED", "RESERVED", "PARTIALLY_FULFILLED"].includes(order.status) ? (
                <Button
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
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
                  <Ban className="mr-2 h-4 w-4" />
                  {cancelling ? t("app.cancelling", undefined, "Cancelling...") : t("sales.order.cancel", undefined, "Cancel order")}
                </Button>
              ) : null}
              <Button variant="ghost" asChild>
                <Link href="/sales/quotations">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  {t("sales.order.backToSales", undefined, "Back to sales")}
                </Link>
              </Button>
            </>
          }
        />

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{t("sales.order.summary", undefined, "Order summary")}</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                <li className="flex items-center justify-between">
                  <span>{t("dashboard.status", undefined, "Status")}</span>
                  <StatusBadge status={order.status} />
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("sales.order.totalNet", undefined, "Total net")}</span>
                  <strong>{toCurrency(order.totalNet, order.currency)}</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("sales.order.totalTax", undefined, "Total tax")}</span>
                  <strong>{toCurrency(order.totalTax, order.currency)}</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>{t("sales.order.totalGross", undefined, "Total gross")}</span>
                  <strong>{toCurrency(order.totalGross, order.currency)}</strong>
                </li>
              </ul>
            </CardContent>
          </Card>

          {canReserve ? (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{t("sales.order.reserveStock", undefined, "Reserve stock")}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <label>
                    {t("sales.order.sourceLocation", undefined, "Source location")}
                    <select
                      className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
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
                  <Button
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
                    <Package className="mr-2 h-4 w-4" />
                    {reserving
                      ? t("sales.order.reserving", undefined, "Reserving...")
                      : t("sales.order.reserveOutstanding", undefined, "Reserve outstanding quantities")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </section>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("sales.order.lineItems", undefined, "Line items")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>{t("dashboard.product", undefined, "Product")}</TableHead>
                  <TableHead>{t("sales.order.qtyOrdered", undefined, "Qty ordered")}</TableHead>
                  <TableHead>{t("sales.order.qtyReserved", undefined, "Qty reserved")}</TableHead>
                  <TableHead>{t("sales.order.qtyInstalled", undefined, "Qty installed")}</TableHead>
                  <TableHead>{t("sales.order.lineTotal", undefined, "Line total")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.product?.sku ?? item.productId}</TableCell>
                    <TableCell>{item.product?.name ?? "\u2014"}</TableCell>
                    <TableCell>{item.quantityOrdered}</TableCell>
                    <TableCell>{item.quantityReserved}</TableCell>
                    <TableCell>{item.quantityInstalled}</TableCell>
                    <TableCell>{toCurrency(item.lineTotal, order.currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("sales.order.reservationTrace", undefined, "Reservation / serial trace")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {(order.reservations ?? []).map((reservation) => (
                <div key={reservation.id} className="rounded-lg border p-3 bg-muted space-y-2">
                  <header className="flex items-center justify-between">
                    <strong>{t("sales.order.reservation", undefined, "Reservation")} {reservation.id.slice(0, 8)}</strong>
                    <StatusBadge status={reservation.status} />
                  </header>
                  <small className="text-muted-foreground">{t("sales.order.source", undefined, "Source")}: {reservation.sourceLocation?.name ?? reservation.sourceLocationId}</small>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {reservation.lines.map((line) => (
                      <li key={line.id}>
                        {line.product?.sku ?? line.productId} · {t("sales.order.qty", undefined, "qty")} {line.quantity}
                        {line.serialUnit?.serialNumber
                          ? ` \u00b7 ${t("sales.order.serial", undefined, "serial")} ${line.serialUnit.serialNumber}`
                          : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {(order.reservations ?? []).length === 0 ? (
                <div className="rounded-lg border p-4 text-center text-muted-foreground">
                  {t("sales.order.noReservations", undefined, "No reservation records attached to this order yet.")}
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ActivityWidget entityType="SALES_ORDER" entityId={order.id} />
          <TimelinePanel entityType="SALES_ORDER" entityId={order.id} />
        </section>
      </div>
    </PermissionGate>
  );
}
