"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { DomainFilter } from "@/lib/types";

interface DomainFilterBarProps {
  moduleKey: string;
  entityType: string;
  onApply: (payload: { filterId?: string; domain?: string }) => void;
}

export function DomainFilterBar({ moduleKey, entityType, onApply }: DomainFilterBarProps) {
  const { t } = useI18n();
  const [filters, setFilters] = useState<DomainFilter[]>([]);
  const [selectedFilterId, setSelectedFilterId] = useState("");
  const [rawDomain, setRawDomain] = useState("");

  useEffect(() => {
    void api
      .listDomainFilters({ moduleKey, entityType })
      .then((data) => {
        setFilters(data);
        setSelectedFilterId(data.find((entry) => entry.isDefault)?.id ?? "");
      })
      .catch(() => {
        setFilters([]);
      });
  }, [moduleKey, entityType]);

  return (
    <div className="card">
      <div className="card-header">
        <h2>{t("filters.serverFilter")}</h2>
      </div>
      <div className="two-col-grid">
        <label>
          {t("filters.savedFilter")}
          <select value={selectedFilterId} onChange={(event) => setSelectedFilterId(event.target.value)}>
            <option value="">{t("app.none")}</option>
            {filters.map((filter) => (
              <option key={filter.id} value={filter.id}>
                {filter.name} ({filter.scope})
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("filters.inlineDomainJson")}
          <input
            placeholder={t("filters.inlineDomainPlaceholder", undefined, '{"field":"status","operator":"eq","value":"OPEN"}')}
            value={rawDomain}
            onChange={(event) => setRawDomain(event.target.value)}
          />
        </label>
      </div>
      <div className="module-actions">
        <button
          className="button"
          type="button"
          onClick={() => onApply({ filterId: selectedFilterId || undefined, domain: rawDomain || undefined })}
        >
          {t("app.apply")}
        </button>
        <button
          className="button ghost"
          type="button"
          onClick={() => {
            setSelectedFilterId("");
            setRawDomain("");
            onApply({});
          }}
        >
          {t("app.clear")}
        </button>
      </div>
    </div>
  );
}
