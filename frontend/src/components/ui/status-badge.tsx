"use client";

import { useI18n } from "@/components/providers/i18n-provider";
import { humanizeCode, translateCode } from "@/lib/i18n";
import { clsx } from "@/lib/utils";

const STATUS_STYLE: Record<string, string> = {
  OPEN: "neutral",
  DRAFT: "neutral",
  SUBMITTED: "warning",
  APPROVED: "info",
  CONVERTED: "success",
  CONFIRMED: "info",
  RESERVED: "warning",
  PARTIALLY_FULFILLED: "warning",
  FULFILLED: "success",
  ACTIVE: "success",
  ACKNOWLEDGED: "info",
  RESOLVED: "success",
  ASSIGNED: "info",
  IN_PROGRESS: "warning",
  COMPLETED: "success",
  ISSUED: "info",
  PARTIALLY_RECEIVED: "warning",
  RECEIVED: "success",
  RUNNING: "info",
  RETRYING: "warning",
  SUCCEEDED: "success",
  FAILED: "danger",
  PARTIAL: "warning",
  HEALTHY: "success",
  WARNING: "warning",
  CRITICAL: "danger",
  CANCELLED: "danger",
  INACTIVE: "danger",
  RETIRED: "danger",
  DONE: "success",
  QUEUED: "neutral",
  RELEASED: "info",
  CONSUMED: "success",
  IN_STOCK: "info",
  INSTALLED: "success",
  RETURNED: "warning",
  SCRAPPED: "danger",
  STALE: "warning",
  OFFLINE: "danger",
  PAUSED: "warning",
  EXPIRED: "danger",
};

export function StatusBadge({ status }: { status?: string }) {
  const { t } = useI18n();

  if (!status) return <span className="badge neutral">{t("app.notAvailable")}</span>;

  const style = STATUS_STYLE[status] ?? "neutral";

  return (
    <span className={clsx("badge", style)}>
      {translateCode(t, "status", status, humanizeCode(status))}
    </span>
  );
}
