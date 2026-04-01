"use client";

import { useEffect, useState } from "react";
import { Upload, FileCheck } from "lucide-react";
import { ModuleHeader } from "@/components/ui/module-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
    <div className="space-y-6">
      <ModuleHeader
        title="Admin · Interoperability Adapters"
        subtitle="Dry-run import/export integrity checks for optional office data ingestion"
      />

      <Card>
        <CardContent className="p-6">
          <div className="space-y-4">
            <label className="space-y-1">
              <span className="text-sm font-medium">Dataset</span>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                value={selectedDataset}
                onChange={(event) => setSelectedDataset(event.target.value)}
              >
                {adapters.map((adapter) => (
                  <option key={adapter.key} value={adapter.key}>
                    {adapter.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-sm font-medium">Payload JSON array</span>
              <Textarea rows={14} value={payload} onChange={(event) => setPayload(event.target.value)} />
            </label>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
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
                <FileCheck className="mr-2 h-4 w-4" />
                Validate dry-run
              </Button>

              <Button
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
                <Upload className="mr-2 h-4 w-4" />
                Run import dry-run
              </Button>
            </div>

            {error ? (
              <Card className="border-destructive/50 bg-destructive/5">
                <CardContent className="p-4 text-destructive">{error}</CardContent>
              </Card>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {validation ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Validation result</CardTitle>
              <span>
                rows {validation.stats.rowsReceived} · errors {validation.stats.errorCount} · warnings{" "}
                {validation.stats.warningCount}
              </span>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <ul className="space-y-2">
              {validation.issues.length === 0 ? (
                <li className="rounded-lg border p-3 space-y-1">No validation issues detected.</li>
              ) : (
                validation.issues.map((issue, index) => (
                  <li key={`${issue.code}-${index}`} className="rounded-lg border p-3 space-y-1">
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
          </CardContent>
        </Card>
      ) : null}

      {importResult ? (
        <Card>
          <CardHeader>
            <CardTitle>Dry-run import summary</CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <ul className="space-y-2">
              <li className="flex items-center justify-between">
                <span>Accepted</span>
                <strong>{importResult.accepted ? "Yes" : "No"}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Processed</span>
                <strong>{importResult.processed ?? 0}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Created</span>
                <strong>{importResult.created ?? 0}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Updated</span>
                <strong>{importResult.updated ?? 0}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Skipped</span>
                <strong>{importResult.skipped ?? 0}</strong>
              </li>
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
