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
import { Technician } from "@/lib/types";

interface TechnicianFormState {
  fullName: string;
  email: string;
  password: string;
  skillLevel: string;
  certifications: string;
}

const DEFAULT_FORM: TechnicianFormState = {
  fullName: "",
  email: "",
  password: "",
  skillLevel: "JUNIOR",
  certifications: "",
};

export default function AdminTechniciansPage() {
  const { filters, setFilters, reset } = usePersistedAdminFilters(
    "admin-scaffold:technicians",
    { q: "", compact: false },
  );

  const [records, setRecords] = useState<Technician[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [form, setForm] = useState<TechnicianFormState>(DEFAULT_FORM);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setRecords(await api.listTechnicians());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load technicians");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const filtered = useMemo(() => {
    const q = String(filters.q ?? "").toLowerCase().trim();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.technician.skillLevel.toLowerCase().includes(q),
    );
  }, [records, filters.q]);

  const columns: AdminDataTableColumn<Technician>[] = useMemo(
    () => [
      {
        key: "name",
        label: "Name",
        render: (row) => <strong>{row.fullName}</strong>,
      },
      {
        key: "email",
        label: "Email",
        render: (row) => row.email,
      },
      {
        key: "skillLevel",
        label: "Skill Level",
        render: (row) => row.technician.skillLevel,
      },
      {
        key: "certifications",
        label: "Certifications",
        render: (row) => row.technician.certifications ?? "—",
      },
      {
        key: "active",
        label: "Status",
        render: (row) => (
          <div className="row-actions compact">
            <StatusBadge status={row.active ? "ACTIVE" : "INACTIVE"} />
            <button
              type="button"
              className="button small"
              onClick={async () => {
                setError(undefined);
                try {
                  await api.setTechnicianActive(row.id, !row.active);
                  await loadRecords();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to update technician");
                }
              }}
            >
              {row.active ? "Deactivate" : "Activate"}
            </button>
          </div>
        ),
      },
      {
        key: "van",
        label: "Van location",
        render: (row) => {
          const van = row.stockLocations[0];
          if (van) return <span className="muted">{van.code}</span>;
          return (
            <button
              type="button"
              className="button small"
              onClick={async () => {
                setError(undefined);
                try {
                  await api.createTechnicianVanLocation(row.id);
                  await loadRecords();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to create van location");
                }
              }}
            >
              Set up van
            </button>
          );
        },
      },
    ],
    [loadRecords],
  );

  return (
    <div className="page-grid">
      <ModuleHeader
        title="Admin · Technicians"
        subtitle="Provision technician accounts for field service assignment"
      />

      <div className="card">
        <AdminActionBar
          query={String(filters.q ?? "")}
          onQueryChange={(value) => setFilters((prev) => ({ ...prev, q: value }))}
          compact={Boolean(filters.compact)}
          onCompactToggle={() => setFilters((prev) => ({ ...prev, compact: !prev.compact }))}
          onResetFilters={reset}
          rightSlot={<small>{loading ? "Loading..." : `${filtered.length} technician(s)`}</small>}
        />

        {error ? <div className="state-card error">{error}</div> : null}

        <AdminDataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => row.id}
          compact={Boolean(filters.compact)}
          emptyState="No technicians found"
        />
      </div>

      <AdminRecordForm
        title="Add Technician"
        subtitle="Creates a user account with the TECHNICIAN role. The user will be prompted to change their password on first login."
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          setError(undefined);
          try {
            await api.createTechnician({
              fullName: form.fullName,
              email: form.email,
              password: form.password,
              skillLevel: form.skillLevel,
              certifications: form.certifications || undefined,
            });
            setForm(DEFAULT_FORM);
            await loadRecords();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create technician");
          } finally {
            setSaving(false);
          }
        }}
        saving={saving}
        submitLabel="Add technician"
      >
        <label>
          Full name
          <input
            value={form.fullName}
            onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
            required
          />
        </label>
        <label>
          Email
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
            required
          />
        </label>
        <label>
          Initial password
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
            required
            minLength={8}
          />
        </label>
        <label>
          Skill level
          <select
            value={form.skillLevel}
            onChange={(e) => setForm((prev) => ({ ...prev, skillLevel: e.target.value }))}
          >
            <option value="JUNIOR">Junior</option>
            <option value="MID">Mid</option>
            <option value="SENIOR">Senior</option>
          </select>
        </label>
        <label>
          Certifications
          <input
            value={form.certifications}
            onChange={(e) => setForm((prev) => ({ ...prev, certifications: e.target.value }))}
            placeholder="e.g. Pump Calibration, Fertigation Controllers"
          />
        </label>
      </AdminRecordForm>
    </div>
  );
}
