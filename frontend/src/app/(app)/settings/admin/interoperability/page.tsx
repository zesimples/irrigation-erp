"use client";

import { useEffect, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { api } from "@/lib/api-client";
import {
  OfficeInteropAdapter,
  OfficeInteropImportResult,
  OfficeInteropValidationResult,
} from "@/lib/types";

export default function AdminInteroperabilityPage() {
  const [adapters, setAdapters] = useState<OfficeInteropAdapter[]>([]);
  const [selectedDataset, setSelectedDataset] = useState("");
  const [payload, setPayload] = useState("[]");
  const [validation, setValidation] = useState<OfficeInteropValidationResult>();
  const [importResult, setImportResult] = useState<OfficeInteropImportResult>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const datasets = await api.listInteroperabilityAdapters();
        setAdapters(datasets);
        setSelectedDataset(datasets[0]?.key ?? "");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load adapters");
      }
    })();
  }, []);

  const rows = () => JSON.parse(payload) as Record<string, unknown>[];

  return (
    <div className="page-grid">
      <ModuleHeader
        title="Admin · Interoperability Adapters"
        subtitle="Dry-run import/export integrity checks for optional office data ingestion"
      />

      <div className="card form-grid">
        <label>
          Dataset
          <select value={selectedDataset} onChange={(event) => setSelectedDataset(event.target.value)}>
            {adapters.map((adapter) => (
              <option key={adapter.key} value={adapter.key}>
                {adapter.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Payload JSON array
          <textarea rows={14} value={payload} onChange={(event) => setPayload(event.target.value)} />
        </label>

        <div className="row-actions">
          <button
            type="button"
            className="button"
            disabled={!selectedDataset || loading}
            onClick={async () => {
              setLoading(true);
              setError(undefined);
              try {
                const result = await api.validateInteroperabilityImport(selectedDataset, rows());
                setValidation(result);
                setImportResult(undefined);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Validation failed");
              } finally {
                setLoading(false);
              }
            }}
          >
            Validate dry-run
          </button>

          <button
            type="button"
            className="button primary"
            disabled={!selectedDataset || loading}
            onClick={async () => {
              setLoading(true);
              setError(undefined);
              try {
                const result = await api.importInteroperabilityDataset(selectedDataset, rows(), true);
                setImportResult(result);
                setValidation(result.validation);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Import dry-run failed");
              } finally {
                setLoading(false);
              }
            }}
          >
            Run import dry-run
          </button>
        </div>

        {error ? <div className="state-card error">{error}</div> : null}
      </div>

      {validation ? (
        <div className="card">
          <div className="card-header">
            <h2>Validation result</h2>
            <span>
              rows {validation.stats.rowsReceived} · errors {validation.stats.errorCount} · warnings{" "}
              {validation.stats.warningCount}
            </span>
          </div>
          <ul className="list-stack">
            {validation.issues.length === 0 ? (
              <li className="list-row">No validation issues detected.</li>
            ) : (
              validation.issues.map((issue, index) => (
                <li key={`${issue.code}-${index}`} className="list-row">
                  <strong>
                    {issue.severity.toUpperCase()} · {issue.code}
                  </strong>
                  <span>
                    row {issue.row} {issue.field ? `(${issue.field})` : ""}
                  </span>
                  <small>{issue.message}</small>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}

      {importResult ? (
        <div className="card">
          <div className="card-header">
            <h2>Dry-run import summary</h2>
          </div>
          <ul className="detail-list">
            <li>
              <span>Accepted</span>
              <strong>{importResult.accepted ? "Yes" : "No"}</strong>
            </li>
            <li>
              <span>Processed</span>
              <strong>{importResult.processed ?? 0}</strong>
            </li>
            <li>
              <span>Created</span>
              <strong>{importResult.created ?? 0}</strong>
            </li>
            <li>
              <span>Updated</span>
              <strong>{importResult.updated ?? 0}</strong>
            </li>
            <li>
              <span>Skipped</span>
              <strong>{importResult.skipped ?? 0}</strong>
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
