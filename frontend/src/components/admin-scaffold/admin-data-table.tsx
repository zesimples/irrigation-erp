"use client";

import { useI18n } from "@/components/providers/i18n-provider";

export interface AdminDataTableColumn<T> {
  key: string;
  label: string;
  className?: string;
  render: (row: T) => React.ReactNode;
}

interface AdminDataTableProps<T> {
  columns: AdminDataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  compact?: boolean;
  emptyState?: string;
}

export function AdminDataTable<T>({
  columns,
  rows,
  rowKey,
  compact = false,
  emptyState,
}: AdminDataTableProps<T>) {
  const { t } = useI18n();

  return (
    <div className="table-wrap admin-table-wrap" data-compact={compact ? "true" : "false"}>
      <table className="admin-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={column.className}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td className="table-empty" colSpan={columns.length}>
                {emptyState ?? t("adminScaffold.noRecords", undefined, "No records found")}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((column) => (
                  <td key={`${rowKey(row)}-${column.key}`} className={column.className}>
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
