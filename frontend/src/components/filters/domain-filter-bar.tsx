"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { DomainFilter } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Filter, X } from "lucide-react";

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
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Filter className="h-4 w-4" />
          {t("filters.serverFilter")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("filters.savedFilter")}</label>
            <select
              value={selectedFilterId}
              onChange={(event) => setSelectedFilterId(event.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("app.none")}</option>
              {filters.map((filter) => (
                <option key={filter.id} value={filter.id}>
                  {filter.name} ({filter.scope})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("filters.inlineDomainJson")}</label>
            <Input
              placeholder={t("filters.inlineDomainPlaceholder", undefined, '{"field":"status","operator":"eq","value":"OPEN"}')}
              value={rawDomain}
              onChange={(event) => setRawDomain(event.target.value)}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => onApply({ filterId: selectedFilterId || undefined, domain: rawDomain || undefined })}
          >
            {t("app.apply")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setSelectedFilterId("");
              setRawDomain("");
              onApply({});
            }}
          >
            <X className="h-4 w-4 mr-1" />
            {t("app.clear")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
