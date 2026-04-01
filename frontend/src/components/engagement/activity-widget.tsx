"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { translateCode } from "@/lib/i18n";
import { Activity } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, CornerDownRight, Plus } from "lucide-react";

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
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium">{t("engagement.activities")}</CardTitle>
          <span className="text-xs text-muted-foreground">
            {t("engagement.openCount", { count: activities.filter((entry) => entry.status === "OPEN").length })}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="space-y-3" onSubmit={createActivity}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">{t("engagement.summary")}</label>
              <Input value={summary} onChange={(event) => setSummary(event.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">{t("engagement.dueDate")}</label>
              <Input
                type="datetime-local"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </div>
          </div>
          <Button size="sm" type="submit" disabled={busy}>
            <Plus className="h-4 w-4 mr-1" />
            {busy ? t("app.saving") : t("engagement.addActivity")}
          </Button>
        </form>

        <div className="space-y-2">
          {activities.map((activity) => (
            <div key={activity.id} className="rounded-lg border p-3 space-y-2">
              <div>
                <p className="text-sm font-medium">{activity.summary}</p>
                <p className="text-xs text-muted-foreground">
                  {translateCode(t, "activityType", activity.activityType, activity.activityType)} · {translateCode(t, "status", activity.status, activity.status)}
                  {activity.dueDate ? ` · ${t("engagement.duePrefix")} ${toDateTime(activity.dueDate)}` : ""}
                </p>
              </div>
              {activity.status === "OPEN" ? (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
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
                    <CheckCircle2 className="h-4 w-4 mr-1" />
                    {t("engagement.complete")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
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
                    <CornerDownRight className="h-4 w-4 mr-1" />
                    {t("engagement.followUp")}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">{t("engagement.noActivities")}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
