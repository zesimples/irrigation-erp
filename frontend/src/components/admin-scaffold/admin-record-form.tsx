"use client";

import { useI18n } from "@/components/providers/i18n-provider";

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
    <div className="card">
      <div className="card-header">
        <div>
          <h2>{title}</h2>
          {subtitle ? <span>{subtitle}</span> : null}
        </div>
      </div>
      <form className="form-grid" onSubmit={onSubmit}>
        {children}
        <div className="row-actions">
          <button type="submit" className="button primary" disabled={Boolean(saving)}>
            {saving
              ? t("adminScaffold.saving", undefined, "Saving...")
              : submitLabel ?? t("adminScaffold.saveRecord", undefined, "Save record")}
          </button>
        </div>
      </form>
    </div>
  );
}
