"use client";

import { useI18n } from "@/components/providers/i18n-provider";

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
    <div className="admin-action-bar">
      <div className="admin-action-bar-main">
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={t("adminScaffold.searchPlaceholder", undefined, "Search records")}
        />

        {statuses && onStatusChange ? (
          <select
            value={status ?? ""}
            onChange={(event) => onStatusChange(event.target.value)}
            aria-label={t("adminScaffold.filterStatus", undefined, "Filter by status")}
          >
            {statuses.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
        ) : null}

        <button type="button" className="button" onClick={onCompactToggle}>
          {compact
            ? t("adminScaffold.densityComfortable", undefined, "Comfortable rows")
            : t("adminScaffold.densityCompact", undefined, "Compact rows")}
        </button>

        <button type="button" className="button ghost" onClick={onResetFilters}>
          {t("adminScaffold.resetFilters", undefined, "Reset filters")}
        </button>
      </div>

      {rightSlot ? <div className="admin-action-bar-extra">{rightSlot}</div> : null}
    </div>
  );
}
