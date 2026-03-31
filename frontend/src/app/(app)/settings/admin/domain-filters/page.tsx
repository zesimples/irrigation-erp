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
import { DomainFilter } from "@/lib/types";

interface DomainFilterFormState {
  moduleKey: string;
  entityType: string;
  name: string;
  description: string;
  scope: "USER" | "GLOBAL";
  isDefault: boolean;
  definitionJson: string;
}

const DEFAULT_DOMAIN_JSON = JSON.stringify(
  {
    and: [
      {
        field: "status",
        op: "=",
        value: "OPEN",
      },
    ],
  },
  null,
  2,
);

const DEFAULT_FORM: DomainFilterFormState = {
  moduleKey: "field_service",
  entityType: "WORK_ORDER",
  name: "",
  description: "",
  scope: "USER",
  isDefault: false,
  definitionJson: DEFAULT_DOMAIN_JSON,
};

export default function AdminDomainFiltersPage() {
  const { filters, setFilters, reset } = usePersistedAdminFilters(
    "admin-scaffold:domain-filters",
    {
      q: "",
      status: "ALL",
      compact: false,
    },
  );

  const [records, setRecords] = useState<DomainFilter[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [form, setForm] = useState<DomainFilterFormState>(DEFAULT_FORM);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(undefined);

    try {
      const response = await api.listAdminScaffoldRecords<DomainFilter>("domain-filters", {
        q: String(filters.q ?? ""),
        status: filters.status === "ALL" ? undefined : String(filters.status),
        page: 1,
        pageSize: 100,
      });

      setRecords(response.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load domain filters");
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
      { value: "USER", label: "User" },
      { value: "GLOBAL", label: "Global" },
    ],
    [],
  );

  const columns: AdminDataTableColumn<DomainFilter>[] = useMemo(
    () => [
      {
        key: "name",
        label: "Filter",
        render: (row) => (
          <div>
            <strong>{row.name}</strong>
            <div className="muted">{row.entityType}</div>
          </div>
        ),
      },
      {
        key: "module",
        label: "Module",
        render: (row) => row.moduleKey,
      },
      {
        key: "scope",
        label: "Scope",
        render: (row) => <StatusBadge status={row.scope} />,
      },
      {
        key: "default",
        label: "Default",
        render: (row) => (row.isDefault ? "✅" : "—"),
      },
      {
        key: "owner",
        label: "Owner",
        render: (row) => row.owner?.fullName ?? "GLOBAL",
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
                await api.updateAdminScaffoldRecord("domain-filters", row.id, {
                  isDefault: !row.isDefault,
                });
                await loadRecords();
              }}
            >
              {row.isDefault ? "Unset default" : "Set default"}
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
        title="Admin · Domain Filters"
        subtitle="Validated DSL filters with permission and scope safeguards"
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
          rightSlot={<small>{loading ? "Loading..." : `${records.length} filter(s)`}</small>}
        />

        {error ? <div className="state-card error">{error}</div> : null}

        <AdminDataTable
          columns={columns}
          rows={records}
          rowKey={(row) => row.id}
          compact={Boolean(filters.compact)}
          emptyState="No domain filters found"
        />
      </div>

      <AdminRecordForm
        title="Create Domain Filter"
        subtitle="Definition is parsed server-side before persistence"
        saving={saving}
        submitLabel="Create domain filter"
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          setError(undefined);

          try {
            const definition = JSON.parse(form.definitionJson) as Record<string, unknown>;

            await api.validateAdminScaffoldPayload("domain-filters", {
              operation: "create",
              payload: {
                moduleKey: form.moduleKey,
                entityType: form.entityType,
                name: form.name,
                description: form.description || undefined,
                scope: form.scope,
                isDefault: form.isDefault,
                definition,
              },
            });

            await api.createAdminScaffoldRecord("domain-filters", {
              moduleKey: form.moduleKey,
              entityType: form.entityType,
              name: form.name,
              description: form.description || undefined,
              scope: form.scope,
              isDefault: form.isDefault,
              definition,
            });

            setForm(DEFAULT_FORM);
            await loadRecords();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create domain filter");
          } finally {
            setSaving(false);
          }
        }}
      >
        <label>
          Module key
          <input
            value={form.moduleKey}
            onChange={(event) => setForm((prev) => ({ ...prev, moduleKey: event.target.value }))}
            required
          />
        </label>
        <label>
          Entity type
          <input
            value={form.entityType}
            onChange={(event) => setForm((prev) => ({ ...prev, entityType: event.target.value }))}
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
          Scope
          <select
            value={form.scope}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, scope: event.target.value as "USER" | "GLOBAL" }))
            }
          >
            <option value="USER">USER</option>
            <option value="GLOBAL">GLOBAL</option>
          </select>
        </label>
        <label className="full-row">
          Description
          <textarea
            rows={2}
            value={form.description}
            onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
          />
        </label>
        <label className="full-row">
          <span>Default filter</span>
          <input
            type="checkbox"
            checked={form.isDefault}
            onChange={(event) => setForm((prev) => ({ ...prev, isDefault: event.target.checked }))}
          />
        </label>
        <label className="full-row">
          Definition JSON
          <textarea
            rows={10}
            value={form.definitionJson}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, definitionJson: event.target.value }))
            }
          />
        </label>
      </AdminRecordForm>
    </div>
  );
}
