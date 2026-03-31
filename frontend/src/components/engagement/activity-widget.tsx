"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";
import { Activity } from "@/lib/types";
import { toDateTime } from "@/lib/utils";

interface ActivityWidgetProps {
  entityType: string;
  entityId: string;
}

export function ActivityWidget({ entityType, entityId }: ActivityWidgetProps) {
  const { t } = useI18n();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [summary, setSummary] = useState(() => t("engagement.followUpWithCustomer"));
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await api.listActivities({ entityType, entityId });
    setActivities(data);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityType, entityId]);

  const createActivity = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.createActivity({
        entityType,
        entityId,
        summary,
        dueDate: dueDate || undefined,
        activityType: "FOLLOW_UP",
      });
      setSummary(t("engagement.followUpWithCustomer"));
      setDueDate("");
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <h2>{t("engagement.activities")}</h2>
        <span>{t("engagement.openCount", { count: activities.filter((entry) => entry.status === "OPEN").length })}</span>
      </div>

      <form className="form-grid" onSubmit={createActivity}>
        <label>
          {t("engagement.summary")}
          <input value={summary} onChange={(event) => setSummary(event.target.value)} required />
        </label>
        <label>
          {t("engagement.dueDate")}
          <input
            type="datetime-local"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </label>
        <button type="submit" className="button" disabled={busy}>
          {busy ? t("app.saving") : t("engagement.addActivity")}
        </button>
      </form>

      <ul className="list-stack">
        {activities.map((activity) => (
          <li key={activity.id} className="list-row">
            <div>
              <strong>{activity.summary}</strong>
              <div className="muted">
                {translateCode(t, "activityType", activity.activityType, activity.activityType)} · {translateCode(t, "status", activity.status, activity.status)}
                {activity.dueDate ? ` · ${t("engagement.duePrefix")} ${toDateTime(activity.dueDate)}` : ""}
              </div>
            </div>
            {activity.status === "OPEN" ? (
              <div className="row-actions">
                <button
                  className="button small"
                  type="button"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api.completeActivity(activity.id, t("engagement.completedFromDetail"));
                      await load();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {t("engagement.complete")}
                </button>
                <button
                  className="button small ghost"
                  type="button"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api.createFollowUpActivity(activity.id, {
                        summary: `${t("engagement.followUpPrefix")} ${activity.summary}`,
                        activityType: "FOLLOW_UP",
                      });
                      await load();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {t("engagement.followUp")}
                </button>
              </div>
            ) : null}
          </li>
        ))}
        {activities.length === 0 ? <li className="muted">{t("engagement.noActivities")}</li> : null}
      </ul>
    </section>
  );
}
