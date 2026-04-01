"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, KpiSkeleton } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, apiRequest } from "@/lib/api-client";
import {
  Customer,
  InstalledAsset,
  InventoryBalance,
  PurchaseOrder,
  SalesOrder,
  StockAlert,
  WorkOrder,
  KpiSnapshot,
  IrrigationKpiSnapshot,
  JobRecord,
} from "@/lib/types";
import { toNumber, toCurrency } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { RefreshCw } from "lucide-react";
import { WorkOrderStatusChart, DeviceHealthChart, OrderStatusChart } from "@/components/charts/dashboard-charts";

interface DashboardData {
  customers: Customer[];
  orders: SalesOrder[];
  balances: InventoryBalance[];
  alerts: StockAlert[];
  workOrders: WorkOrder[];
  assets: InstalledAsset[];
  purchaseOrders: PurchaseOrder[];
}

const emptyData: DashboardData = {
  customers: [],
  orders: [],
  balances: [],
  alerts: [],
  workOrders: [],
  assets: [],
  purchaseOrders: [],
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [kpiSnapshot, setKpiSnapshot] = useState<KpiSnapshot | null>(null);
  const [irrigationSnapshot, setIrrigationSnapshot] = useState<IrrigationKpiSnapshot | null>(null);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const safe = async <T,>(promiseFactory: () => Promise<T>, fallback: T) => {
      try {
        return await promiseFactory();
      } catch {
        return fallback;
      }
    };

    try {
      const [
        customers,
        orders,
        balances,
        alerts,
        workOrders,
        assets,
        purchaseOrders,
        snapshot,
        irrigation,
        jobData,
      ] = await Promise.all([
        safe(() => api.listCustomers(), []),
        safe(() => api.listSalesOrders(), []),
        safe(() => api.listBalances(), []),
        safe(() => api.listAlerts("OPEN"), []),
        safe(() => api.listWorkOrders(), []),
        safe(() => api.listInstalledAssets(), []),
        safe(() => api.listPurchaseOrders(), []),
        safe(() => api.getKpiSnapshot(), null),
        safe(() => api.getIrrigationKpiSnapshot(), null),
        safe(() => api.listJobs(5), []),
      ]);

      setData({
        customers,
        orders,
        balances,
        alerts,
        workOrders,
        assets,
        purchaseOrders,
      });
      setKpiSnapshot(snapshot);
      setIrrigationSnapshot(irrigation);
      setJobs(jobData);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : t("dashboard.error.load", undefined, "Failed to load dashboard data"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const kpis = useMemo(() => {
    const openWorkOrders =
      kpiSnapshot?.openWorkOrders ?? data.workOrders.filter((wo) => wo.status !== "COMPLETED").length;
    const issuedPos =
      kpiSnapshot?.pendingPurchaseOrders ??
      data.purchaseOrders.filter((po) => ["ISSUED", "PARTIALLY_RECEIVED"].includes(po.status)).length;
    const totalStockValue = data.balances.reduce((acc, balance) => {
      const unitGuess = toNumber(balance.product?.reorderPoint, 0) || 1;
      return acc + unitGuess * balance.quantityOnHand;
    }, 0);

    return [
      { label: t("dashboard.kpi.customers", undefined, "Customers"), value: data.customers.length },
      { label: t("dashboard.kpi.salesOrders", undefined, "Sales Orders"), value: data.orders.length },
      { label: t("dashboard.kpi.openWorkOrders", undefined, "Open Work Orders"), value: openWorkOrders },
      { label: t("dashboard.kpi.lowStockAlerts", undefined, "Low Stock Alerts"), value: kpiSnapshot?.lowStockAlerts ?? data.alerts.length },
      { label: t("dashboard.kpi.installedAssets", undefined, "Installed Assets"), value: data.assets.length },
      { label: t("dashboard.kpi.pendingPos", undefined, "POs Awaiting Receipt"), value: issuedPos },
      { label: t("dashboard.kpi.openActivities", undefined, "Open Activities"), value: kpiSnapshot?.openActivities ?? "—" },
      {
        label: t("dashboard.kpi.activeDevicesHealthy", undefined, "Active Devices (Healthy)"),
        value: irrigationSnapshot?.activeDevicesHealthy ?? "—",
      },
      {
        label: t("dashboard.kpi.staleDevices", undefined, "Stale Devices"),
        value: irrigationSnapshot?.staleDevices ?? "—",
      },
      {
        label: t("dashboard.kpi.avgFreshness", undefined, "Avg Data Freshness"),
        value:
          irrigationSnapshot?.avgDataFreshnessMinutes !== undefined
            ? `${irrigationSnapshot.avgDataFreshnessMinutes} ${t("dashboard.minutes", undefined, "min")}`
            : "—",
      },
      { label: t("dashboard.kpi.inventorySignal", undefined, "Inventory Signal"), value: toCurrency(totalStockValue, "EUR") },
    ];
  }, [data, irrigationSnapshot, kpiSnapshot, t]);

  if (loading) return <KpiSkeleton count={11} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <div className="space-y-6">
      <ModuleHeader
        title={t("dashboard.title")}
        subtitle={
          lastUpdated
            ? `${t("dashboard.subtitle")} · ${t("dashboard.lastUpdated", undefined, "Last updated")} ${lastUpdated.toLocaleTimeString()}`
            : t("dashboard.subtitle")
        }
        actions={
          <Button variant="ghost" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            {t("app.refresh")}
          </Button>
        }
      />

      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-4">
              <span className="text-sm text-muted-foreground">{kpi.label}</span>
              <strong className="block text-xl">{kpi.value}</strong>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <WorkOrderStatusChart
          workOrders={data.workOrders}
          title={t("dashboard.workOrdersByStatus", undefined, "Work Orders by Status")}
        />
        <DeviceHealthChart
          snapshot={irrigationSnapshot}
          title={t("dashboard.deviceHealth", undefined, "Device Health")}
        />
        <OrderStatusChart
          orders={data.orders}
          title={t("dashboard.salesOrdersByStatus", undefined, "Sales Orders by Status")}
        />
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.reliabilitySnapshot", undefined, "Irrigation reliability snapshot")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              <li className="flex items-center justify-between">
                <span>{t("dashboard.healthyDevices", undefined, "Healthy devices")}</span>
                <strong>{irrigationSnapshot?.activeDevicesHealthy ?? "—"}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>{t("dashboard.warningDevices", undefined, "Warning devices")}</span>
                <strong>{irrigationSnapshot?.activeDevicesWarning ?? "—"}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>{t("dashboard.criticalDevices", undefined, "Critical devices")}</span>
                <strong>{irrigationSnapshot?.activeDevicesCritical ?? "—"}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>{t("dashboard.staleTelemetryDevices", undefined, "Stale telemetry devices")}</span>
                <strong>{irrigationSnapshot?.staleDevices ?? "—"}</strong>
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.mttrRepeatFailures", undefined, "MTTR and repeat failures")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {Object.entries(irrigationSnapshot?.mttrByEquipmentType ?? {}).map(([equipmentType, mttr]) => (
                <li key={`mttr-${equipmentType}`} className="flex items-center justify-between">
                  <span>{equipmentType} · MTTR</span>
                  <strong>{mttr}h</strong>
                </li>
              ))}
              {Object.entries(irrigationSnapshot?.repeatFailuresByModel ?? {}).map(([model, count]) => (
                <li key={`repeat-${model}`} className="flex items-center justify-between">
                  <span>{model} · {t("dashboard.repeatFailures", undefined, "repeat failures")}</span>
                  <strong>{count}</strong>
                </li>
              ))}
              {Object.keys(irrigationSnapshot?.repeatFailuresByModel ?? {}).length === 0 &&
              Object.keys(irrigationSnapshot?.mttrByEquipmentType ?? {}).length === 0 ? (
                <li className="text-muted-foreground">{t("dashboard.noMttrSignals", undefined, "No MTTR or repeat-failure signals yet.")}</li>
              ) : null}
            </ul>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>{t("dashboard.lowStockAlerts")}</CardTitle>
          <span className="text-sm text-muted-foreground">{t("dashboard.activeCount", { count: data.alerts.length }, `${data.alerts.length} active`)}</span>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("dashboard.product", undefined, "Product")}</TableHead>
                <TableHead>{t("dashboard.location", undefined, "Location")}</TableHead>
                <TableHead>{t("dashboard.available", undefined, "Available")}</TableHead>
                <TableHead>{t("dashboard.threshold", undefined, "Threshold")}</TableHead>
                <TableHead>{t("dashboard.status", undefined, "Status")}</TableHead>
                <TableHead>{t("dashboard.action", undefined, "Action")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.alerts.map((alert) => (
                <TableRow key={alert.id}>
                  <TableCell>{alert.product?.name ?? alert.productId}</TableCell>
                  <TableCell>{alert.location?.name ?? alert.locationId}</TableCell>
                  <TableCell>{alert.availableQuantity}</TableCell>
                  <TableCell>{alert.threshold}</TableCell>
                  <TableCell>
                    <StatusBadge status={alert.status} />
                  </TableCell>
                  <TableCell>
                    {hasPermission("inventory.alerts.ack") && alert.status === "OPEN" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyAlertId === alert.id}
                        onClick={async () => {
                          setBusyAlertId(alert.id);
                          try {
                            await apiRequest(`inventory/alerts/${alert.id}/ack`, {
                              method: "POST",
                              body: JSON.stringify({ note: t("dashboard.acknowledgedFromDashboard", undefined, "Acknowledged from dashboard") }),
                            });
                            await load();
                          } finally {
                            setBusyAlertId(null);
                          }
                        }}
                      >
                        {busyAlertId === alert.id
                          ? t("app.saving")
                          : t("dashboard.acknowledge", undefined, "Acknowledge")}
                      </Button>
                    ) : (
                      <span>—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {data.alerts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {t("dashboard.noLowStockAlerts")}
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>{t("dashboard.asyncJobs", undefined, "Async jobs")}</CardTitle>
          <span className="text-sm text-muted-foreground">{t("dashboard.recentCount", { count: jobs.length }, `${jobs.length} recent`)}</span>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {jobs.map((job) => (
              <li key={job.id}>
                <strong>{job.type}</strong>
                <div className="text-muted-foreground">
                  {job.status} · {job.id.slice(0, 8)}
                </div>
              </li>
            ))}
            {jobs.length === 0 ? <li className="text-muted-foreground">{t("dashboard.noJobsYet", undefined, "No jobs yet.")}</li> : null}
          </ul>
        </CardContent>
      </Card>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.fulfilmentPipeline", undefined, "Fulfilment pipeline")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              <li className="flex items-center justify-between">
                <span>{t("dashboard.salesOrdersReserved", undefined, "Sales orders reserved")}</span>
                <strong>{data.orders.filter((order) => order.status === "RESERVED").length}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>{t("dashboard.installationsInProgress", undefined, "Installations in progress")}</span>
                <strong>
                  {
                    data.workOrders.filter(
                      (workOrder) =>
                        workOrder.type === "INSTALLATION" &&
                        ["ASSIGNED", "IN_PROGRESS"].includes(workOrder.status),
                    ).length
                  }
                </strong>
              </li>
              <li className="flex items-center justify-between">
                <span>{t("dashboard.purchaseOrdersPartiallyReceived", undefined, "Purchase orders partially received")}</span>
                <strong>
                  {
                    data.purchaseOrders.filter(
                      (purchaseOrder) => purchaseOrder.status === "PARTIALLY_RECEIVED",
                    ).length
                  }
                </strong>
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.seededDemoPath", undefined, "Seeded demo path")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="space-y-2 list-decimal list-inside">
              <li>{t("dashboard.demoStep1", undefined, "Log in as admin (password: ChangeMe123!).")}</li>
              <li>{t("dashboard.demoStep2", undefined, "Open CRM and inspect seeded customer CUST-AGRO-LIS-001.")}</li>
              <li>{t("dashboard.demoStep3", undefined, "Create a quotation in Sales and convert it to a sales order.")}</li>
              <li>{t("dashboard.demoStep4", undefined, "Reserve stock from Sales Order detail.")}</li>
              <li>{t("dashboard.demoStep5", undefined, "Assign + start installation work order, then complete installation.")}</li>
              <li>{t("dashboard.demoStep6", undefined, "Validate resulting asset timeline in Installed Assets.")}</li>
            </ol>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
