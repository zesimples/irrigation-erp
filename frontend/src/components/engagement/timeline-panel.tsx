"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { TimelineEntry } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageSquarePlus } from "lucide-react";

interface TimelinePanelProps {
  entityType: string;
  entityId: string;
}

export function TimelinePanel({ entityType, entityId }: TimelinePanelProps) {
  const { t } = useI18n();
  const [entries, setEntries] = useState<TimelineEntry[]>([]);
  const [note, setNote] = useState(() => t("timeline.internalNote"));
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await api.getTimeline(entityType, entityId);
    setEntries(data);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityType, entityId]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.addTimelineNote(entityType, entityId, { body: note });
      setNote(t("timeline.internalNote"));
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium">{t("timeline.timeline")}</CardTitle>
          <span className="text-xs text-muted-foreground">
            {t("timeline.eventsCount", { count: entries.length })}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="space-y-3" onSubmit={submit}>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t("timeline.addNote")}</label>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} />
          </div>
          <Button size="sm" type="submit" disabled={busy}>
            <MessageSquarePlus className="h-4 w-4 mr-1" />
            {busy ? t("timeline.posting") : t("timeline.postNote")}
          </Button>
        </form>

        <div className="space-y-0">
          {entries.map((entry) => (
            <div key={entry.id} className="border-l-2 border-primary/30 pl-4 py-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{entry.title}</p>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {entry.kind} · {toDateTime(entry.createdAt)}
                </span>
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">
                {entry.body || t("app.noDetails")}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
