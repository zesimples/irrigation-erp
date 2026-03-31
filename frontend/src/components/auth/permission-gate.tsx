"use client";

import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";

interface PermissionGateProps {
  permission?: string | string[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function PermissionGate({ permission, children, fallback }: PermissionGateProps) {
  const { hasPermission, loading } = useAuth();
  const { t } = useI18n();

  if (loading) {
    return <div className="state-card">{t("states.checkingPermissions")}</div>;
  }

  if (!hasPermission(permission)) {
    return (
      fallback ?? (
        <div className="state-card error">
          {t("states.noPermissionArea")}
        </div>
      )
    );
  }

  return <>{children}</>;
}
