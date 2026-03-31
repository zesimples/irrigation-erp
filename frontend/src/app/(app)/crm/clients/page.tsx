"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AdminActionBar } from "@/components/admin-scaffold/admin-action-bar";
import { usePersistedAdminFilters } from "@/components/admin-scaffold/use-persisted-admin-filters";
import { PermissionGate } from "@/components/auth/permission-gate";
import { DomainFilterBar } from "@/components/filters/domain-filter-bar";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { ModuleHeader } from "@/components/ui/module-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { api, apiRequest } from "@/lib/api-client";
import { Customer } from "@/lib/types";
import { toDateTime } from "@/lib/utils";

export default function CrmClientsPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [serverFilter, setServerFilter] = useState<{ filterId?: string; domain?: string }>({});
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

  const [form, setForm] = useState({
    legalName: "",
    email: "",
    phone: "",
    vatNumber: "",
    notes: "",
    createStarterSite: false,
    siteCode: "",
    siteName: "",
    irrigationType: "",
  });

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

    return customers.filter((customer) => {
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
  }, [customers, filters.query, filters.status]);

  const createCustomer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreating(true);

    try {
      const createdCustomer = await apiRequest<Customer>("crm/customers", {
        method: "POST",
        body: JSON.stringify({
          legalName: form.legalName,
          email: form.email || undefined,
          phone: form.phone || undefined,
          vatNumber: form.vatNumber || undefined,
          notes: form.notes || undefined,
        }),
      });

      if (form.createStarterSite && form.siteCode && form.siteName) {
        await apiRequest(`crm/customers/${createdCustomer.id}/sites`, {
          method: "POST",
          body: JSON.stringify({
            siteCode: form.siteCode,
            siteName: form.siteName,
            irrigationType: form.irrigationType || undefined,
            active: true,
          }),
        });
      }

      setForm({
        legalName: "",
        email: "",
        phone: "",
        vatNumber: "",
        notes: "",
        createStarterSite: false,
        siteCode: "",
        siteName: "",
        irrigationType: "",
      });
      await load();
    } finally {
      setCreating(false);
    }
  };

  if (loading) return <LoadingState label={t("crm.loadingClients", undefined, "Loading CRM clients…")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="crm.customers.read">
      <div className="page-grid">
        <ModuleHeader
          title={t("crm.clients.title", undefined, "CRM · Clients")}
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

        <section className="card">
          <AdminActionBar
            query={String(filters.query ?? "")}
            onQueryChange={(value) => setFilters((prev) => ({ ...prev, query: value }))}
            status={String(filters.status ?? "ALL")}
            statuses={[
              { value: "ALL", label: "All" },
              { value: "ACTIVE", label: "Active" },
              { value: "INACTIVE", label: "Inactive" },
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

          <div className="table-wrap" data-compact={Boolean(filters.compact) ? "true" : "false"}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("crm.clients.code", undefined, "Code")}</th>
                  <th>{t("crm.clients.legalName", undefined, "Legal name")}</th>
                  <th>Status</th>
                  <th>{t("crm.clients.contacts", undefined, "Contacts")}</th>
                  <th>{t("crm.clients.sites", undefined, "Sites")}</th>
                  <th>{t("crm.clients.created", undefined, "Created")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((customer) => (
                  <tr key={customer.id}>
                    <td>{customer.code}</td>
                    <td>
                      <strong>{customer.legalName}</strong>
                      <div className="muted">
                        {customer.email || customer.phone || t("crm.clients.noContact", undefined, "No contact")}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={customer.status} />
                    </td>
                    <td>{customer.contacts.length}</td>
                    <td>{customer.sites.length}</td>
                    <td>{toDateTime(customer.createdAt)}</td>
                    <td>
                      <div className="row-actions compact">
                        <Link href={`/crm/clients/${customer.id}`} className="button small ghost">
                          {t("crm.clients.open", undefined, "Open")}
                        </Link>
                        <Link
                          href={`/sales/quotations?customerId=${customer.id}`}
                          className="button small"
                        >
                          New quotation
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-empty">
                      {t("crm.clients.noCustomersMatch", undefined, "No customers match the active filter.")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        {hasPermission("crm.customers.write") ? (
          <section className="card">
            <div className="card-header">
              <h2>{t("crm.clients.newCustomer", undefined, "New customer")}</h2>
              <span>
                Fast create: customer + first property in one submit (reduces 2 clicks to 1 flow)
              </span>
            </div>
            <form className="form-grid two-col" onSubmit={createCustomer}>
              <label>
                {t("crm.clients.legalName", undefined, "Legal name")}
                <input
                  required
                  value={form.legalName}
                  onChange={(event) => setForm((prev) => ({ ...prev, legalName: event.target.value }))}
                />
              </label>
              <label>
                {t("crm.clients.vatNumber", undefined, "VAT number")}
                <input
                  value={form.vatNumber}
                  onChange={(event) => setForm((prev) => ({ ...prev, vatNumber: event.target.value }))}
                />
              </label>
              <label>
                {t("auth.email")}
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                />
              </label>
              <label>
                {t("crm.clients.phone", undefined, "Phone")}
                <input
                  value={form.phone}
                  onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
                />
              </label>
              <label className="full-row">
                {t("crm.clients.notes", undefined, "Notes")}
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
                />
              </label>

              <label className="full-row checkbox-row">
                <input
                  type="checkbox"
                  checked={form.createStarterSite}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, createStarterSite: event.target.checked }))
                  }
                />
                Create starter property/site immediately
              </label>

              {form.createStarterSite ? (
                <>
                  <label>
                    Site code
                    <input
                      required={form.createStarterSite}
                      value={form.siteCode}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, siteCode: event.target.value }))
                      }
                    />
                  </label>
                  <label>
                    Site name
                    <input
                      required={form.createStarterSite}
                      value={form.siteName}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, siteName: event.target.value }))
                      }
                    />
                  </label>
                  <label className="full-row">
                    Irrigation type
                    <input
                      value={form.irrigationType}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, irrigationType: event.target.value }))
                      }
                    />
                  </label>
                </>
              ) : null}

              <div className="full-row">
                <button type="submit" className="button primary" disabled={creating}>
                  {creating
                    ? t("crm.clients.creating", undefined, "Creating…")
                    : t("crm.clients.createCustomer", undefined, "Create customer")}
                </button>
              </div>
            </form>
          </section>
        ) : null}
      </div>
    </PermissionGate>
  );
}
