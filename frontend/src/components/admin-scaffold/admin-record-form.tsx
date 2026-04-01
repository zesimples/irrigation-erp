"use client";

import { useI18n } from "@/components/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Save } from "lucide-react";

interface AdminRecordFormProps {
  title: string;
  subtitle?: string;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  saving?: boolean;
  submitLabel?: string;
  children: React.ReactNode;
}

export function AdminRecordForm({
  title,
  subtitle,
  onSubmit,
  saving,
  submitLabel,
  children,
}: AdminRecordFormProps) {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {subtitle ? <CardDescription>{subtitle}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={onSubmit}>
          {children}
          <div className="flex items-center gap-2 pt-2">
            <Button type="submit" disabled={Boolean(saving)}>
              <Save className="h-4 w-4 mr-1" />
              {saving
                ? t("adminScaffold.saving", undefined, "Saving...")
                : submitLabel ?? t("adminScaffold.saveRecord", undefined, "Save record")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
