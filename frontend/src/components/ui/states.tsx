"use client";

import { useI18n } from "@/components/providers/i18n-provider";

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n();

  return <div className="state-card">{label ?? t("app.loading")}</div>;
}

export function ErrorState({
  error,
  onRetry,
}: {
  error: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();

  return (
    <div className="state-card error">
      <div>{error}</div>
      {onRetry ? (
        <button type="button" className="button ghost" onClick={onRetry}>
          {t("app.retry")}
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="state-card">
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
    </div>
  );
}
