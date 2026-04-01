"use client";

import { useI18n } from "@/components/providers/i18n-provider";
import { humanizeCode, translateCode } from "@/lib/i18n";
import { Badge, type BadgeProps } from "@/components/ui/badge-ui";

const STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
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
  FAILED: "destructive",
  PARTIAL: "warning",
  HEALTHY: "success",
  WARNING: "warning",
  CRITICAL: "destructive",
  CANCELLED: "destructive",
  INACTIVE: "destructive",
  RETIRED: "destructive",
  DONE: "success",
  QUEUED: "neutral",
  RELEASED: "info",
  CONSUMED: "success",
  IN_STOCK: "info",
  INSTALLED: "success",
  RETURNED: "warning",
  SCRAPPED: "destructive",
  STALE: "warning",
  OFFLINE: "destructive",
  PAUSED: "warning",
  EXPIRED: "destructive",
};

export function StatusBadge({ status }: { status?: string }) {
  const { t } = useI18n();

  if (!status) return <Badge variant="neutral">{t("app.notAvailable")}</Badge>;

  const variant = STATUS_VARIANT[status] ?? "neutral";

  return (
    <Badge variant={variant}>
      {translateCode(t, "status", status, humanizeCode(status))}
    </Badge>
  );
}
