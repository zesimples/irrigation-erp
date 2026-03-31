"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { TimelineEntry } from "@/lib/types";
import { toDateTime } from "@/lib/utils";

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
    <section className="card">
      <div className="card-header">
        <h2>{t("timeline.timeline")}</h2>
        <span>{t("timeline.eventsCount", { count: entries.length })}</span>
      </div>

      <form className="form-grid" onSubmit={submit}>
        <label>
          {t("timeline.addNote")}
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} />
        </label>
        <button className="button" type="submit" disabled={busy}>
          {busy ? t("timeline.posting") : t("timeline.postNote")}
        </button>
      </form>

      <ol className="timeline">
        {entries.map((entry) => (
          <li key={entry.id}>
            <div>
              <strong>{entry.title}</strong>
              <small>
                {entry.kind} · {toDateTime(entry.createdAt)}
              </small>
            </div>
            <p>{entry.body || t("app.noDetails")}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
