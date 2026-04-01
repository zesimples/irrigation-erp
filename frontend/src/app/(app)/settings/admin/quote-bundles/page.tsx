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
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api-client";
import { QuoteBundleTemplate } from "@/lib/types";

interface QuoteBundleFormState {
  code: string;
  name: string;
  currency: string;
  description: string;
  sourceBundleId: string;
  itemsJson: string;
}

const DEFAULT_ITEMS_JSON = JSON.stringify(
  [
    {
      productId: "<product-id>",
      quantity: 1,
      unitPrice: 0,
      taxRate: 23,
      discountPct: 0,
    },
  ],
  null,
  2,
);

const DEFAULT_FORM: QuoteBundleFormState = {
  code: "",
  name: "",
  currency: "EUR",
  description: "",
  sourceBundleId: "",
  itemsJson: DEFAULT_ITEMS_JSON,
};

export default function AdminQuoteBundlesPage() {
  const { filters, setFilters, reset } = usePersistedAdminFilters(
    "admin-scaffold:quote-bundle-templates",
    {
      q: "",
      status: "ALL",
      compact: false,
    },
  );

  const [records, setRecords] = useState<QuoteBundleTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [form, setForm] = useState<QuoteBundleFormState>(DEFAULT_FORM);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(undefined);

    try {
      const response = await api.listAdminScaffoldRecords<QuoteBundleTemplate>("quote-bundle-templates", {
        q: String(filters.q ?? ""),
        status: filters.status === "ALL" ? undefined : String(filters.status),
        page: 1,
        pageSize: 100,
      });

      setRecords(response.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load quote bundles");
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

  const columns: AdminDataTableColumn<QuoteBundleTemplate>[] = useMemo(
    () => [
      {
        key: "code",
        label: "Code",
        render: (row) => <strong>{row.code}</strong>,
      },
      {
        key: "name",
        label: "Name",
        render: (row) => (
          <div>
            <div>{row.name}</div>
            <small>{row.description ?? "—"}</small>
          </div>
        ),
      },
      {
        key: "items",
        label: "Template Lines",
        render: (row) => `${row.items.length} line(s)`,
      },
      {
        key: "status",
        label: "Status",
        render: (row) => <StatusBadge status={(row as { active?: boolean }).active === false ? "INACTIVE" : "ACTIVE"} />,
      },
      {
        key: "actions",
        label: "Actions",
        render: (row) => (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await api.updateAdminScaffoldRecord("quote-bundle-templates", row.id, {
                  active: (row as { active?: boolean }).active === false,
                });
                await loadRecords();
              }}
            >
              {(row as { active?: boolean }).active === false ? "Activate" : "Deactivate"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setForm((prev) => ({
                  ...prev,
                  sourceBundleId: row.id,
                  itemsJson: JSON.stringify(
                    row.items.map((item) => ({
                      productId: item.productId,
                      quantity: item.quantity,
                      unitPrice: item.unitPrice,
                      taxRate: item.taxRate,
                      discountPct: item.discountPct,
                    })),
                    null,
                    2,
                  ),
                }));
              }}
            >
              Load lines
            </Button>
          </div>
        ),
      },
    ],
    [loadRecords],
  );

  const sourceOptions = useMemo(
    () => [
      { id: "", label: "Manual JSON" },
      ...records.map((record) => ({ id: record.id, label: `${record.code} · ${record.name}` })),
    ],
    [records],
  );

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Admin · Quote Bundle Templates"
        subtitle="Reusable sales templates migrated to scaffold list/filter/form patterns"
      />

      <Card>
        <CardContent className="p-6">
          <AdminActionBar
            query={String(filters.q ?? "")}
            onQueryChange={(value) => setFilters((prev) => ({ ...prev, q: value }))}
            status={String(filters.status ?? "ALL")}
            statuses={statuses}
            onStatusChange={(value) => setFilters((prev) => ({ ...prev, status: value }))}
            compact={Boolean(filters.compact)}
            onCompactToggle={() => setFilters((prev) => ({ ...prev, compact: !prev.compact }))}
            onResetFilters={reset}
            rightSlot={<small>{loading ? "Loading..." : `${records.length} bundle(s)`}</small>}
          />

          {error ? (
            <Card className="border-destructive/50 bg-destructive/5 mt-3">
              <CardContent className="p-4 text-destructive">{error}</CardContent>
            </Card>
          ) : null}

          <AdminDataTable
            columns={columns}
            rows={records}
            rowKey={(row) => row.id}
            compact={Boolean(filters.compact)}
            emptyState="No quote templates for current filter"
          />
        </CardContent>
      </Card>

      <AdminRecordForm
        title="Create Quote Bundle"
        subtitle="Use manual productId JSON or load lines from an existing template"
        saving={saving}
        submitLabel="Create template"
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          setError(undefined);

          try {
            const parsedItems = JSON.parse(form.itemsJson) as Array<Record<string, unknown>>;

            await api.validateAdminScaffoldPayload("quote-bundle-templates", {
              operation: "create",
              payload: {
                code: form.code,
                name: form.name,
                currency: form.currency,
                description: form.description || undefined,
                items: parsedItems,
              },
            });

            await api.createAdminScaffoldRecord("quote-bundle-templates", {
              code: form.code,
              name: form.name,
              currency: form.currency,
              description: form.description || undefined,
              items: parsedItems,
            });

            setForm(DEFAULT_FORM);
            await loadRecords();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create quote bundle");
          } finally {
            setSaving(false);
          }
        }}
      >
        <label className="space-y-1">
          <span className="text-sm font-medium">Code</span>
          <Input
            value={form.code}
            onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
            required
          />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium">Name</span>
          <Input
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            required
          />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium">Currency</span>
          <Input
            value={form.currency}
            onChange={(event) => setForm((prev) => ({ ...prev, currency: event.target.value }))}
            required
          />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium">Source template</span>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            value={form.sourceBundleId}
            onChange={(event) => {
              const sourceBundleId = event.target.value;
              const source = records.find((entry) => entry.id === sourceBundleId);

              setForm((prev) => ({
                ...prev,
                sourceBundleId,
                itemsJson: source
                  ? JSON.stringify(
                      source.items.map((item) => ({
                        productId: item.productId,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        taxRate: item.taxRate,
                        discountPct: item.discountPct,
                      })),
                      null,
                      2,
                    )
                  : prev.itemsJson,
              }));
            }}
          >
            {sourceOptions.map((option) => (
              <option key={option.id || "manual"} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="sm:col-span-2 space-y-1">
          <span className="text-sm font-medium">Description</span>
          <Textarea
            rows={2}
            value={form.description}
            onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
          />
        </label>
        <label className="sm:col-span-2 space-y-1">
          <span className="text-sm font-medium">Items JSON</span>
          <Textarea
            rows={10}
            value={form.itemsJson}
            onChange={(event) => setForm((prev) => ({ ...prev, itemsJson: event.target.value }))}
          />
        </label>
      </AdminRecordForm>
    </div>
  );
}
