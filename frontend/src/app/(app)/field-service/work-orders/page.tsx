"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { DomainFilterBar } from "@/components/filters/domain-filter-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination, paginateItems } from "@/components/ui/pagination";
import { api, apiRequest } from "@/lib/api-client";
import { Customer, InstalledAsset, SalesOrder, WorkOrder } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";

const workOrderSchema = z.object({
  type: z.enum(["INSTALLATION", "MAINTENANCE", "REPAIR"]),
  customerId: z.string().min(1, "Customer is required"),
  siteId: z.string(),
  salesOrderId: z.string(),
  installedAssetId: z.string(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  description: z.string().min(1, "Description is required"),
  scheduledStart: z.string(),
  scheduledEnd: z.string(),
});

type WorkOrderFormData = z.infer<typeof workOrderSchema>;

export default function WorkOrdersPage() {
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [serverFilter, setServerFilter] = useState<{ filterId?: string; domain?: string }>({});
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset: resetForm,
    formState: { errors, isSubmitting },
  } = useForm<WorkOrderFormData>({
    resolver: zodResolver(workOrderSchema),
    defaultValues: {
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
    },
  });

  const watchedCustomerId = watch("customerId");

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
      if (!watchedCustomerId && customerData[0]?.id) {
        setValue("customerId", customerData[0].id);
      }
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
    const result = workOrders.filter((workOrder) =>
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
    setPage(1);
    return result;
  }, [workOrders, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginatedWorkOrders = paginateItems(filtered, page, PAGE_SIZE);

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === watchedCustomerId),
    [customers, watchedCustomerId],
  );

  if (loading) {
    return (
      <LoadingState
        label={t("workOrders.loadingWorkspace", undefined, "Loading field service workspace...")}
      />
    );
  }

  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="field_service.work_orders.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("workOrders.title", undefined, "Field Service · Work Orders")}
          subtitle={t(
            "workOrders.subtitle",
            undefined,
            "Track installation and maintenance execution with assignment and completion controls.",
          )}
          actions={
            <Input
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

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("workOrders.listTitle", undefined, "Work orders")}</CardTitle>
              <span className="text-muted-foreground text-sm">{filtered.length}</span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>WO</TableHead>
                  <TableHead>{t("workOrders.type", undefined, "Type")}</TableHead>
                  <TableHead>{t("crm.clients.customers", undefined, "Customer")}</TableHead>
                  <TableHead>{t("workOrders.technician", undefined, "Technician")}</TableHead>
                  <TableHead>{t("workOrders.priority", undefined, "Priority")}</TableHead>
                  <TableHead>{t("dashboard.status", undefined, "Status")}</TableHead>
                  <TableHead>{t("workOrders.scheduled", undefined, "Scheduled")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedWorkOrders.map((workOrder) => (
                  <TableRow key={workOrder.id}>
                    <TableCell>{workOrder.workOrderNumber}</TableCell>
                    <TableCell>{translateCode(t, "workOrderType", workOrder.type, workOrder.type)}</TableCell>
                    <TableCell>{workOrder.customer?.legalName ?? workOrder.customerId}</TableCell>
                    <TableCell>
                      {workOrder.assignedTechnician?.fullName ||
                        t("workOrders.unassigned", undefined, "Unassigned")}
                    </TableCell>
                    <TableCell>{translateCode(t, "priority", workOrder.priority, workOrder.priority)}</TableCell>
                    <TableCell>
                      <StatusBadge status={workOrder.status} />
                    </TableCell>
                    <TableCell>{workOrder.scheduledStart ? toDateTime(workOrder.scheduledStart) : t("app.notAvailable")}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/field-service/work-orders/${workOrder.id}`}>
                          {t("crm.clients.open", undefined, "Open")}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground">
                      {t("workOrders.noneInFilter", undefined, "No work orders in current filter.")}
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
            {totalPages > 1 && (
              <div className="pt-4 border-t mt-4">
                <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
              </div>
            )}
          </CardContent>
        </Card>

        {hasPermission("field_service.work_orders.write") ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("workOrders.createTitle", undefined, "Create work order")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-4"
                onSubmit={handleSubmit(async (data) => {
                  await apiRequest("field-service/work-orders", {
                    method: "POST",
                    body: JSON.stringify({
                      type: data.type,
                      customerId: data.customerId,
                      siteId: data.siteId || undefined,
                      salesOrderId: data.salesOrderId || undefined,
                      installedAssetId: data.installedAssetId || undefined,
                      priority: data.priority,
                      description: data.description,
                      scheduledStart: data.scheduledStart || undefined,
                      scheduledEnd: data.scheduledEnd || undefined,
                    }),
                  });
                  resetForm();
                  await load();
                })}
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField label={t("workOrders.type", undefined, "Type")} error={errors.type?.message}>
                    <select {...register("type")}>
                      <option value="INSTALLATION">{t("workOrderType.INSTALLATION")}</option>
                      <option value="MAINTENANCE">{t("workOrderType.MAINTENANCE")}</option>
                      <option value="REPAIR">{t("workOrderType.REPAIR")}</option>
                    </select>
                  </FormField>
                  <FormField label={t("workOrders.priority", undefined, "Priority")} error={errors.priority?.message}>
                    <select {...register("priority")}>
                      <option value="LOW">{t("priority.LOW")}</option>
                      <option value="MEDIUM">{t("priority.MEDIUM")}</option>
                      <option value="HIGH">{t("priority.HIGH")}</option>
                      <option value="CRITICAL">{t("priority.CRITICAL")}</option>
                    </select>
                  </FormField>
                  <FormField label={t("crm.clients.customers", undefined, "Customer")} error={errors.customerId?.message} required>
                    <select
                      {...register("customerId", {
                        onChange: () => setValue("siteId", ""),
                      })}
                    >
                      <option value="">{t("workOrders.selectCustomer", undefined, "Select customer")}</option>
                      {customers.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {customer.code} · {customer.legalName}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField label={t("crm.clients.sites", undefined, "Site")}>
                    <select {...register("siteId")}>
                      <option value="">{t("app.none")}</option>
                      {(selectedCustomer?.sites ?? []).map((site) => (
                        <option key={site.id} value={site.id}>
                          {site.siteCode} · {site.siteName}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField label={t("workOrders.salesOrderInstallation", undefined, "Sales order (installation)")}>
                    <select {...register("salesOrderId")}>
                      <option value="">{t("app.none")}</option>
                      {orders
                        .filter((order) => order.customerId === watchedCustomerId)
                        .map((order) => (
                          <option key={order.id} value={order.id}>
                            {order.orderNumber} · {translateCode(t, "status", order.status, order.status)}
                          </option>
                        ))}
                    </select>
                  </FormField>
                  <FormField label={t("workOrders.assetMaintenance", undefined, "Installed asset (maintenance)")}>
                    <select {...register("installedAssetId")}>
                      <option value="">{t("app.none")}</option>
                      {assets
                        .filter((asset) => asset.customerId === watchedCustomerId)
                        .map((asset) => (
                          <option key={asset.id} value={asset.id}>
                            {asset.assetTag} · {asset.product?.name || asset.productId}
                          </option>
                        ))}
                    </select>
                  </FormField>
                </div>

                <FormField label={t("workOrders.description", undefined, "Description")} error={errors.description?.message} required>
                  <Textarea rows={3} {...register("description")} />
                </FormField>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField label={t("workOrders.scheduledStart", undefined, "Scheduled start")}>
                    <Input type="datetime-local" {...register("scheduledStart")} />
                  </FormField>
                  <FormField label={t("workOrders.scheduledEnd", undefined, "Scheduled end")}>
                    <Input type="datetime-local" {...register("scheduledEnd")} />
                  </FormField>
                </div>

                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? t("crm.clients.creating", undefined, "Creating...")
                    : t("workOrders.createAction", undefined, "Create work order")}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </PermissionGate>
  );
}
