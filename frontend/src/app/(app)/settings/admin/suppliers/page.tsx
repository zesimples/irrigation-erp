"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminActionBar } from "@/components/admin-scaffold/admin-action-bar";
import {
  AdminDataTable,
  AdminDataTableColumn,
} from "@/components/admin-scaffold/admin-data-table";
import { AdminRecordForm } from "@/components/admin-scaffold/admin-record-form";
import { usePersistedAdminFilters } from "@/components/admin-scaffold/use-persisted-admin-filters";
import { ModuleHeader } from "@/components/ui/module-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { api } from "@/lib/api-client";
import { Supplier } from "@/lib/types";

interface SupplierFormState {
  code: string;
  name: string;
  email: string;
  phone: string;
}

const DEFAULT_FORM: SupplierFormState = {
  code: "",
  name: "",
  email: "",
  phone: "",
};

export default function AdminSuppliersPage() {
  const { filters, setFilters, reset } = usePersistedAdminFilters(
    "admin-scaffold:suppliers",
    {
      q: "",
      status: "ALL",
      compact: false,
    },
  );

  const [records, setRecords] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [form, setForm] = useState<SupplierFormState>(DEFAULT_FORM);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(undefined);

    try {
      const response = await api.listAdminScaffoldRecords<Supplier>("suppliers", {
        q: String(filters.q ?? ""),
        status: filters.status === "ALL" ? undefined : String(filters.status),
        page: 1,
        pageSize: 100,
      });

      setRecords(response.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load suppliers");
    } finally {
      setLoading(false);
    }
  }, [filters.q, filters.status]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const statuses = useMemo(
    () => [
      { value: "ALL", label: "All" },
      { value: "ACTIVE", label: "Active" },
      { value: "INACTIVE", label: "Inactive" },
    ],
    [],
  );

  const columns: AdminDataTableColumn<Supplier>[] = useMemo(
    () => [
      {
        key: "code",
        label: "Code",
        render: (row) => <strong>{row.code}</strong>,
      },
      {
        key: "name",
        label: "Name",
        render: (row) => row.name,
      },
      {
        key: "contact",
        label: "Contact",
        render: (row) => (
          <div>
            <div>{row.email ?? "—"}</div>
            <small>{row.phone ?? "—"}</small>
          </div>
        ),
      },
      {
        key: "status",
        label: "Status",
        render: (row) => <StatusBadge status={row.active === false ? "INACTIVE" : "ACTIVE"} />,
      },
      {
        key: "actions",
        label: "Actions",
        render: (row) => (
          <div className="row-actions compact">
            <button
              type="button"
              className="button small"
              onClick={async () => {
                await api.updateAdminScaffoldRecord("suppliers", row.id, {
                  active: row.active === false,
                });
                await loadRecords();
              }}
            >
              {row.active === false ? "Activate" : "Deactivate"}
            </button>
          </div>
        ),
      },
    ],
    [loadRecords],
  );

  return (
    <div className="page-grid">
      <ModuleHeader
        title="Admin · Suppliers"
        subtitle="Scaffolded low-risk reference entity with persisted filters and compact table mode"
      />

      <div className="card">
        <AdminActionBar
          query={String(filters.q ?? "")}
          onQueryChange={(value) => setFilters((prev) => ({ ...prev, q: value }))}
          status={String(filters.status ?? "ALL")}
          statuses={statuses}
          onStatusChange={(value) => setFilters((prev) => ({ ...prev, status: value }))}
          compact={Boolean(filters.compact)}
          onCompactToggle={() => setFilters((prev) => ({ ...prev, compact: !prev.compact }))}
          onResetFilters={reset}
          rightSlot={<small>{loading ? "Loading..." : `${records.length} supplier(s)`}</small>}
        />

        {error ? <div className="state-card error">{error}</div> : null}

        <AdminDataTable
          columns={columns}
          rows={records}
          rowKey={(row) => row.id}
          compact={Boolean(filters.compact)}
          emptyState="No suppliers match current filters"
        />
      </div>

      <AdminRecordForm
        title="Create Supplier"
        subtitle="Validation and permissions are enforced by backend admin scaffold hooks"
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          setError(undefined);

          try {
            await api.validateAdminScaffoldPayload("suppliers", {
              operation: "create",
              payload: {
                code: form.code,
                name: form.name,
                email: form.email || undefined,
                phone: form.phone || undefined,
              },
            });

            await api.createAdminScaffoldRecord("suppliers", {
              code: form.code,
              name: form.name,
              email: form.email || undefined,
              phone: form.phone || undefined,
            });

            setForm(DEFAULT_FORM);
            await loadRecords();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create supplier");
          } finally {
            setSaving(false);
          }
        }}
        saving={saving}
        submitLabel="Create supplier"
      >
        <label>
          Code
          <input
            value={form.code}
            onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
            required
          />
        </label>
        <label>
          Name
          <input
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            required
          />
        </label>
        <label>
          Email
          <input
            type="email"
            value={form.email}
            onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
          />
        </label>
        <label>
          Phone
          <input
            value={form.phone}
            onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
          />
        </label>
      </AdminRecordForm>
    </div>
  );
}
