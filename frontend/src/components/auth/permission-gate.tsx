"use client";

import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, Loader2 } from "lucide-react";

interface PermissionGateProps {
  permission?: string | string[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function PermissionGate({ permission, children, fallback }: PermissionGateProps) {
  const { hasPermission, loading } = useAuth();
  const { t } = useI18n();

  if (loading) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex items-center gap-3 p-6">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          <span className="text-sm text-muted-foreground">{t("states.checkingPermissions")}</span>
        </CardContent>
      </Card>
    );
  }

  if (!hasPermission(permission)) {
    return (
      fallback ?? (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="flex items-center gap-3 p-6">
            <AlertCircle className="h-4 w-4 text-destructive" />
            <span className="text-sm text-destructive">{t("states.noPermissionArea")}</span>
          </CardContent>
        </Card>
      )
    );
  }

  return <>{children}</>;
}
