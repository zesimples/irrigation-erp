"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { DomainFilterBar } from "@/components/filters/domain-filter-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { api, apiRequest } from "@/lib/api-client";
import { Customer, InstalledAsset, SalesOrder, WorkOrder } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";

export default function WorkOrdersPage() {
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [serverFilter, setServerFilter] = useState<{ filterId?: string; domain?: string }>({});
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const [form, setForm] = useState({
    type: "INSTALLATION",
    customerId: "",
    siteId: "",
    salesOrderId: "",
    installedAssetId: "",
    priority: "MEDIUM",
    description: t(
      "workOrders.defaultDescription",
      undefined,
      "Install controller and commission irrigation zones",
    ),
    scheduledStart: "",
    scheduledEnd: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [workOrderData, customerData, orderData, assetData] = await Promise.all([
        api.listWorkOrders(serverFilter),
        api.listCustomers().catch(() => []),
        api.listSalesOrders().catch(() => []),
        api.listInstalledAssets().catch(() => []),
      ]);

      setWorkOrders(workOrderData);
      setCustomers(customerData);
      setOrders(orderData);
      setAssets(assetData);
      setForm((prev) => ({
        ...prev,
        customerId: prev.customerId || customerData[0]?.id || "",
      }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("workOrders.error.load", undefined, "Failed to load work orders"),
      );
    } finally {
      setLoading(false);
    }
  }, [serverFilter, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const text = query.toLowerCase().trim();
    if (!text) return workOrders;
    return workOrders.filter((workOrder) =>
      [
        workOrder.workOrderNumber,
        workOrder.description,
        workOrder.customer?.legalName,
        workOrder.assignedTechnician?.fullName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(text),
    );
  }, [workOrders, query]);

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === form.customerId),
    [customers, form.customerId],
  );

  if (loading) {
    return (
      <LoadingState
        label={t("workOrders.loadingWorkspace", undefined, "Loading field service workspace…")}
      />
    );
  }

  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="field_service.work_orders.read">
      <div className="page-grid">
        <ModuleHeader
          title={t("workOrders.title", undefined, "Field Service · Work Orders")}
          subtitle={t(
            "workOrders.subtitle",
            undefined,
            "Track installation and maintenance execution with assignment and completion controls.",
          )}
          actions={
            <input
              className="input"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t(
                "workOrders.searchPlaceholder",
                undefined,
                "Search WO number, customer, description",
              )}
            />
          }
        />

        <DomainFilterBar
          moduleKey="field-service"
          entityType="WORK_ORDER"
          onApply={(payload) => setServerFilter(payload)}
        />

        <section className="card">
          <div className="card-header">
            <h2>{t("workOrders.listTitle", undefined, "Work orders")}</h2>
            <span>{filtered.length}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>WO</th>
                  <th>{t("workOrders.type", undefined, "Type")}</th>
                  <th>{t("crm.clients.customers", undefined, "Customer")}</th>
                  <th>{t("workOrders.technician", undefined, "Technician")}</th>
                  <th>{t("workOrders.priority", undefined, "Priority")}</th>
                  <th>{t("dashboard.status", undefined, "Status")}</th>
                  <th>{t("workOrders.scheduled", undefined, "Scheduled")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((workOrder) => (
                  <tr key={workOrder.id}>
                    <td>{workOrder.workOrderNumber}</td>
                    <td>{translateCode(t, "workOrderType", workOrder.type, workOrder.type)}</td>
                    <td>{workOrder.customer?.legalName ?? workOrder.customerId}</td>
                    <td>
                      {workOrder.assignedTechnician?.fullName ||
                        t("workOrders.unassigned", undefined, "Unassigned")}
                    </td>
                    <td>{translateCode(t, "priority", workOrder.priority, workOrder.priority)}</td>
                    <td>
                      <StatusBadge status={workOrder.status} />
                    </td>
                    <td>{workOrder.scheduledStart ? toDateTime(workOrder.scheduledStart) : t("app.notAvailable")}</td>
                    <td>
                      <Link
                        href={`/field-service/work-orders/${workOrder.id}`}
                        className="button small ghost"
                      >
                        {t("crm.clients.open", undefined, "Open")}
                      </Link>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="table-empty">
                      {t("workOrders.noneInFilter", undefined, "No work orders in current filter.")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        {hasPermission("field_service.work_orders.write") ? (
          <section className="card">
            <div className="card-header">
              <h2>{t("workOrders.createTitle", undefined, "Create work order")}</h2>
            </div>
            <form
              className="form-grid"
              onSubmit={async (event: FormEvent<HTMLFormElement>) => {
                event.preventDefault();
                setCreating(true);
                try {
                  await apiRequest("field-service/work-orders", {
                    method: "POST",
                    body: JSON.stringify({
                      type: form.type,
                      customerId: form.customerId,
                      siteId: form.siteId || undefined,
                      salesOrderId: form.salesOrderId || undefined,
                      installedAssetId: form.installedAssetId || undefined,
                      priority: form.priority,
                      description: form.description,
                      scheduledStart: form.scheduledStart || undefined,
                      scheduledEnd: form.scheduledEnd || undefined,
                    }),
                  });
                  await load();
                } finally {
                  setCreating(false);
                }
              }}
            >
              <div className="three-col-grid">
                <label>
                  {t("workOrders.type", undefined, "Type")}
                  <select
                    value={form.type}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, type: event.target.value }))
                    }
                  >
                    <option value="INSTALLATION">{t("workOrderType.INSTALLATION")}</option>
                    <option value="MAINTENANCE">{t("workOrderType.MAINTENANCE")}</option>
                    <option value="REPAIR">{t("workOrderType.REPAIR")}</option>
                  </select>
                </label>
                <label>
                  {t("workOrders.priority", undefined, "Priority")}
                  <select
                    value={form.priority}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, priority: event.target.value }))
                    }
                  >
                    <option value="LOW">{t("priority.LOW")}</option>
                    <option value="MEDIUM">{t("priority.MEDIUM")}</option>
                    <option value="HIGH">{t("priority.HIGH")}</option>
                    <option value="CRITICAL">{t("priority.CRITICAL")}</option>
                  </select>
                </label>
                <label>
                  {t("crm.clients.customers", undefined, "Customer")}
                  <select
                    value={form.customerId}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        customerId: event.target.value,
                        siteId: "",
                      }))
                    }
                    required
                  >
                    <option value="">{t("workOrders.selectCustomer", undefined, "Select customer")}</option>
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.code} · {customer.legalName}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="three-col-grid">
                <label>
                  {t("crm.clients.sites", undefined, "Site")}
                  <select
                    value={form.siteId}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, siteId: event.target.value }))
                    }
                  >
                    <option value="">{t("app.none")}</option>
                    {(selectedCustomer?.sites ?? []).map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.siteCode} · {site.siteName}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("workOrders.salesOrderInstallation", undefined, "Sales order (installation)")}
                  <select
                    value={form.salesOrderId}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, salesOrderId: event.target.value }))
                    }
                  >
                    <option value="">{t("app.none")}</option>
                    {orders
                      .filter((order) => order.customerId === form.customerId)
                      .map((order) => (
                        <option key={order.id} value={order.id}>
                          {order.orderNumber} · {translateCode(t, "status", order.status, order.status)}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {t("workOrders.assetMaintenance", undefined, "Installed asset (maintenance)")}
                  <select
                    value={form.installedAssetId}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, installedAssetId: event.target.value }))
                    }
                  >
                    <option value="">{t("app.none")}</option>
                    {assets
                      .filter((asset) => asset.customerId === form.customerId)
                      .map((asset) => (
                        <option key={asset.id} value={asset.id}>
                          {asset.assetTag} · {asset.product?.name || asset.productId}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              <label>
                {t("workOrders.description", undefined, "Description")}
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, description: event.target.value }))
                  }
                />
              </label>

              <div className="two-col-grid">
                <label>
                  {t("workOrders.scheduledStart", undefined, "Scheduled start")}
                  <input
                    type="datetime-local"
                    value={form.scheduledStart}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, scheduledStart: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("workOrders.scheduledEnd", undefined, "Scheduled end")}
                  <input
                    type="datetime-local"
                    value={form.scheduledEnd}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, scheduledEnd: event.target.value }))
                    }
                  />
                </label>
              </div>

              <button type="submit" className="button primary" disabled={creating}>
                {creating
                  ? t("crm.clients.creating", undefined, "Creating…")
                  : t("workOrders.createAction", undefined, "Create work order")}
              </button>
            </form>
          </section>
        ) : null}
      </div>
    </PermissionGate>
  );
}
