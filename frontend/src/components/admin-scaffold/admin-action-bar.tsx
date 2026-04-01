"use client";

import { useI18n } from "@/components/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, RotateCcw, Rows3, Rows4 } from "lucide-react";

interface AdminActionBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  status?: string;
  statuses?: Array<{ value: string; label: string }>;
  onStatusChange?: (value: string) => void;
  compact: boolean;
  onCompactToggle: () => void;
  onResetFilters: () => void;
  rightSlot?: React.ReactNode;
}

export function AdminActionBar({
  query,
  onQueryChange,
  status,
  statuses,
  onStatusChange,
  compact,
  onCompactToggle,
  onResetFilters,
  rightSlot,
}: AdminActionBarProps) {
  const { t } = useI18n();

  return (
    <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={t("adminScaffold.searchPlaceholder", undefined, "Search records")}
            className="pl-8 w-[220px]"
          />
        </div>

        {statuses && onStatusChange ? (
          <select
            value={status ?? ""}
            onChange={(event) => onStatusChange(event.target.value)}
            aria-label={t("adminScaffold.filterStatus", undefined, "Filter by status")}
            className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {statuses.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        ) : null}

        <Button variant="outline" size="sm" onClick={onCompactToggle}>
          {compact ? <Rows3 className="h-4 w-4 mr-1" /> : <Rows4 className="h-4 w-4 mr-1" />}
          {compact
            ? t("adminScaffold.densityComfortable", undefined, "Comfortable")
            : t("adminScaffold.densityCompact", undefined, "Compact")}
        </Button>

        <Button variant="ghost" size="sm" onClick={onResetFilters}>
          <RotateCcw className="h-4 w-4 mr-1" />
          {t("adminScaffold.resetFilters", undefined, "Reset")}
        </Button>
      </div>

      {rightSlot ? <div className="flex items-center gap-2 flex-wrap">{rightSlot}</div> : null}
    </div>
  );
}
