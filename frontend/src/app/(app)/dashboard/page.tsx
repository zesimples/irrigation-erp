"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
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

  if (loading) return <LoadingState label={t("dashboard.loading", undefined, "Loading dashboard KPIs and alerts…")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <div className="page-grid">
      <ModuleHeader
        title={t("dashboard.title")}
        subtitle={
          lastUpdated
            ? `${t("dashboard.subtitle")} · ${t("dashboard.lastUpdated", undefined, "Last updated")} ${lastUpdated.toLocaleTimeString()}`
            : t("dashboard.subtitle")
        }
        actions={
          <button type="button" className="button ghost" onClick={() => void load()}>
            {t("app.refresh")}
          </button>
        }
      />

      <section className="kpi-grid">
        {kpis.map((kpi) => (
          <article key={kpi.label} className="card kpi-card">
            <span>{kpi.label}</span>
            <strong>{kpi.value}</strong>
          </article>
        ))}
      </section>

      <section className="two-col-grid">
        <article className="card">
          <div className="card-header">
            <h2>{t("dashboard.reliabilitySnapshot", undefined, "Irrigation reliability snapshot")}</h2>
          </div>
          <ul className="list-stack">
            <li>
              <span>{t("dashboard.healthyDevices", undefined, "Healthy devices")}</span>
              <strong>{irrigationSnapshot?.activeDevicesHealthy ?? "—"}</strong>
            </li>
            <li>
              <span>{t("dashboard.warningDevices", undefined, "Warning devices")}</span>
              <strong>{irrigationSnapshot?.activeDevicesWarning ?? "—"}</strong>
            </li>
            <li>
              <span>{t("dashboard.criticalDevices", undefined, "Critical devices")}</span>
              <strong>{irrigationSnapshot?.activeDevicesCritical ?? "—"}</strong>
            </li>
            <li>
              <span>{t("dashboard.staleTelemetryDevices", undefined, "Stale telemetry devices")}</span>
              <strong>{irrigationSnapshot?.staleDevices ?? "—"}</strong>
            </li>
          </ul>
        </article>

        <article className="card">
          <div className="card-header">
            <h2>{t("dashboard.mttrRepeatFailures", undefined, "MTTR and repeat failures")}</h2>
          </div>
          <ul className="list-stack">
            {Object.entries(irrigationSnapshot?.mttrByEquipmentType ?? {}).map(([equipmentType, mttr]) => (
              <li key={`mttr-${equipmentType}`}>
                <span>{equipmentType} · MTTR</span>
                <strong>{mttr}h</strong>
              </li>
            ))}
            {Object.entries(irrigationSnapshot?.repeatFailuresByModel ?? {}).map(([model, count]) => (
              <li key={`repeat-${model}`}>
                <span>{model} · {t("dashboard.repeatFailures", undefined, "repeat failures")}</span>
                <strong>{count}</strong>
              </li>
            ))}
            {Object.keys(irrigationSnapshot?.repeatFailuresByModel ?? {}).length === 0 &&
            Object.keys(irrigationSnapshot?.mttrByEquipmentType ?? {}).length === 0 ? (
              <li className="muted">{t("dashboard.noMttrSignals", undefined, "No MTTR or repeat-failure signals yet.")}</li>
            ) : null}
          </ul>
        </article>
      </section>

      <section className="card">
        <div className="card-header">
          <h2>{t("dashboard.lowStockAlerts")}</h2>
          <span>{t("dashboard.activeCount", { count: data.alerts.length }, `${data.alerts.length} active`)}</span>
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
              {data.alerts.map((alert) => (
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
                      </button>
                    ) : (
                      <span>—</span>
                    )}
                  </td>
                </tr>
              ))}
              {data.alerts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    {t("dashboard.noLowStockAlerts")}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <h2>{t("dashboard.asyncJobs", undefined, "Async jobs")}</h2>
          <span>{t("dashboard.recentCount", { count: jobs.length }, `${jobs.length} recent`)}</span>
        </div>
        <ul className="list-stack">
          {jobs.map((job) => (
            <li key={job.id}>
              <strong>{job.type}</strong>
              <div className="muted">
                {job.status} · {job.id.slice(0, 8)}
              </div>
            </li>
          ))}
          {jobs.length === 0 ? <li className="muted">{t("dashboard.noJobsYet", undefined, "No jobs yet.")}</li> : null}
        </ul>
      </section>

      <section className="two-col-grid">
        <article className="card">
          <div className="card-header">
            <h2>{t("dashboard.fulfilmentPipeline", undefined, "Fulfilment pipeline")}</h2>
          </div>
          <ul className="list-stack">
            <li>
              <span>{t("dashboard.salesOrdersReserved", undefined, "Sales orders reserved")}</span>
              <strong>{data.orders.filter((order) => order.status === "RESERVED").length}</strong>
            </li>
            <li>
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
            <li>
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
        </article>

        <article className="card">
          <div className="card-header">
            <h2>{t("dashboard.seededDemoPath", undefined, "Seeded demo path")}</h2>
          </div>
          <ol className="list-stack ordered">
            <li>{t("dashboard.demoStep1", undefined, "Log in as admin (password: ChangeMe123!).")}</li>
            <li>{t("dashboard.demoStep2", undefined, "Open CRM and inspect seeded customer CUST-AGRO-LIS-001.")}</li>
            <li>{t("dashboard.demoStep3", undefined, "Create a quotation in Sales and convert it to a sales order.")}</li>
            <li>{t("dashboard.demoStep4", undefined, "Reserve stock from Sales Order detail.")}</li>
            <li>{t("dashboard.demoStep5", undefined, "Assign + start installation work order, then complete installation.")}</li>
            <li>{t("dashboard.demoStep6", undefined, "Validate resulting asset timeline in Installed Assets.")}</li>
          </ol>
        </article>
      </section>
    </div>
  );
}
