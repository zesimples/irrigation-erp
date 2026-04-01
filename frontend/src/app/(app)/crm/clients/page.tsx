"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Pagination, paginateItems } from "@/components/ui/pagination";
import { AdminActionBar } from "@/components/admin-scaffold/admin-action-bar";
import { usePersistedAdminFilters } from "@/components/admin-scaffold/use-persisted-admin-filters";
import { PermissionGate } from "@/components/auth/permission-gate";
import { DomainFilterBar } from "@/components/filters/domain-filter-bar";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ModuleHeader } from "@/components/ui/module-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api, apiRequest } from "@/lib/api-client";
import { Customer } from "@/lib/types";
import { toDateTime } from "@/lib/utils";

const customerSchema = z
  .object({
    legalName: z.string().min(1, "Legal name is required"),
    email: z.string().email("Invalid email").or(z.literal("")),
    phone: z.string(),
    vatNumber: z.string(),
    notes: z.string(),
    createStarterSite: z.boolean(),
    siteCode: z.string(),
    siteName: z.string(),
    irrigationType: z.string(),
  })
  .refine(
    (data) => !data.createStarterSite || data.siteCode.length > 0,
    { message: "Site code is required", path: ["siteCode"] },
  )
  .refine(
    (data) => !data.createStarterSite || data.siteName.length > 0,
    { message: "Site name is required", path: ["siteName"] },
  );

type CustomerFormData = z.infer<typeof customerSchema>;

export default function CrmClientsPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [serverFilter, setServerFilter] = useState<{ filterId?: string; domain?: string }>({});
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const { filters, setFilters, reset } = usePersistedAdminFilters(
    "crm-clients-office-filters",
    {
      query: "",
      status: "ALL",
      compact: false,
    },
  );

  const {
    register,
    handleSubmit,
    watch,
    reset: resetForm,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormData>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      legalName: "",
      email: "",
      phone: "",
      vatNumber: "",
      notes: "",
      createStarterSite: false,
      siteCode: "",
      siteName: "",
      irrigationType: "",
    },
  });

  const createStarterSite = watch("createStarterSite");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.listCustomers(serverFilter);
      setCustomers(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("crm.error.loadCustomers", undefined, "Failed to load customers"),
      );
    } finally {
      setLoading(false);
    }
  }, [serverFilter, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const text = String(filters.query ?? "").trim().toLowerCase();
    const status = String(filters.status ?? "ALL");

    const result = customers.filter((customer) => {
      const queryMatch = !text
        ? true
        : [customer.code, customer.legalName, customer.email, customer.phone]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(text);

      const statusMatch =
        status === "ALL" ? true : status === "ACTIVE" ? customer.status === "ACTIVE" : customer.status === "INACTIVE";

      return queryMatch && statusMatch;
    });
    setPage(1);
    return result;
  }, [customers, filters.query, filters.status]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginatedCustomers = paginateItems(filtered, page, PAGE_SIZE);

  const createCustomer = async (data: CustomerFormData) => {
    const createdCustomer = await apiRequest<Customer>("crm/customers", {
      method: "POST",
      body: JSON.stringify({
        legalName: data.legalName,
        email: data.email || undefined,
        phone: data.phone || undefined,
        vatNumber: data.vatNumber || undefined,
        notes: data.notes || undefined,
      }),
    });

    if (data.createStarterSite && data.siteCode && data.siteName) {
      await apiRequest(`crm/customers/${createdCustomer.id}/sites`, {
        method: "POST",
        body: JSON.stringify({
          siteCode: data.siteCode,
          siteName: data.siteName,
          irrigationType: data.irrigationType || undefined,
          active: true,
        }),
      });
    }

    resetForm();
    await load();
  };

  if (loading) return <LoadingState label={t("crm.loadingClients", undefined, "Loading CRM clients...")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="crm.customers.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("crm.clients.title", undefined, "CRM \u00b7 Clients")}
          subtitle={t(
            "crm.clients.subtitle",
            undefined,
            "List and drill into client accounts, sites, and primary contacts.",
          )}
        />

        <DomainFilterBar
          moduleKey="crm"
          entityType="CRM_CUSTOMER"
          onApply={(payload) => setServerFilter(payload)}
        />

        <Card>
          <CardContent className="p-0">
            <AdminActionBar
              query={String(filters.query ?? "")}
              onQueryChange={(value) => setFilters((prev) => ({ ...prev, query: value }))}
              status={String(filters.status ?? "ALL")}
              statuses={[
                { value: "ALL", label: t("filter.all", undefined, "All") },
                { value: "ACTIVE", label: t("filter.active", undefined, "Active") },
                { value: "INACTIVE", label: t("filter.inactive", undefined, "Inactive") },
              ]}
              onStatusChange={(value) => setFilters((prev) => ({ ...prev, status: value }))}
              compact={Boolean(filters.compact)}
              onCompactToggle={() => setFilters((prev) => ({ ...prev, compact: !prev.compact }))}
              onResetFilters={reset}
              rightSlot={
                <small>
                  {t("crm.clients.shownCount", { count: filtered.length }, `${filtered.length} shown`)}
                </small>
              }
            />

            <Table data-compact={Boolean(filters.compact) ? "true" : "false"}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("crm.clients.code", undefined, "Code")}</TableHead>
                  <TableHead>{t("crm.clients.legalName", undefined, "Legal name")}</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>{t("crm.clients.contacts", undefined, "Contacts")}</TableHead>
                  <TableHead>{t("crm.clients.sites", undefined, "Sites")}</TableHead>
                  <TableHead>{t("crm.clients.created", undefined, "Created")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedCustomers.map((customer) => (
                  <TableRow key={customer.id}>
                    <TableCell>{customer.code}</TableCell>
                    <TableCell>
                      <strong>{customer.legalName}</strong>
                      <div className="text-muted-foreground text-sm">
                        {customer.email || customer.phone || t("crm.clients.noContact", undefined, "No contact")}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={customer.status} />
                    </TableCell>
                    <TableCell>{customer.contacts.length}</TableCell>
                    <TableCell>{customer.sites.length}</TableCell>
                    <TableCell>{toDateTime(customer.createdAt)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={`/crm/clients/${customer.id}`}>
                            {t("crm.clients.open", undefined, "Open")}
                          </Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/sales/quotations?customerId=${customer.id}`}>
                            {t("form.newQuotation", undefined, "New quotation")}
                          </Link>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
                      {t("crm.clients.noCustomersMatch", undefined, "No customers match the active filter.")}
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
            {totalPages > 1 && (
              <div className="p-4 border-t">
                <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
              </div>
            )}
          </CardContent>
        </Card>

        {hasPermission("crm.customers.write") ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("crm.clients.newCustomer", undefined, "New customer")}</CardTitle>
              <span className="text-muted-foreground text-sm">
                Fast create: customer + first property in one submit (reduces 2 clicks to 1 flow)
              </span>
            </CardHeader>
            <CardContent>
              <form className="grid grid-cols-1 sm:grid-cols-2 gap-4" onSubmit={handleSubmit(createCustomer)}>
                <FormField label={t("crm.clients.legalName", undefined, "Legal name")} error={errors.legalName?.message} required>
                  <Input {...register("legalName")} />
                </FormField>
                <FormField label={t("crm.clients.vatNumber", undefined, "VAT number")} error={errors.vatNumber?.message}>
                  <Input {...register("vatNumber")} />
                </FormField>
                <FormField label={t("auth.email")} error={errors.email?.message}>
                  <Input type="email" {...register("email")} />
                </FormField>
                <FormField label={t("crm.clients.phone", undefined, "Phone")} error={errors.phone?.message}>
                  <Input {...register("phone")} />
                </FormField>
                <FormField label={t("crm.clients.notes", undefined, "Notes")} error={errors.notes?.message} className="sm:col-span-2">
                  <Textarea rows={2} {...register("notes")} />
                </FormField>

                <label className="sm:col-span-2 flex items-center gap-2">
                  <input type="checkbox" {...register("createStarterSite")} />
                  {t("form.createStarterSite", undefined, "Create starter property/site immediately")}
                </label>

                {createStarterSite ? (
                  <>
                    <FormField label={t("form.siteCode", undefined, "Site code")} error={errors.siteCode?.message} required>
                      <Input {...register("siteCode")} />
                    </FormField>
                    <FormField label={t("form.siteName", undefined, "Site name")} error={errors.siteName?.message} required>
                      <Input {...register("siteName")} />
                    </FormField>
                    <FormField label={t("form.irrigationType", undefined, "Irrigation type")} error={errors.irrigationType?.message} className="sm:col-span-2">
                      <Input {...register("irrigationType")} />
                    </FormField>
                  </>
                ) : null}

                <div className="sm:col-span-2">
                  <Button type="submit" disabled={isSubmitting}>
                    <Plus className="mr-2 h-4 w-4" />
                    {isSubmitting
                      ? t("crm.clients.creating", undefined, "Creating...")
                      : t("crm.clients.createCustomer", undefined, "Create customer")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </PermissionGate>
  );
}
