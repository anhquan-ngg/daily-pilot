"use client";

import { Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmAction } from "@/components/shared/confirm-delete";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { elapsedSeconds } from "../services/time-service";
import type { TimeEntryListItem } from "../services/time-service";
import { formatDuration } from "@/lib/utils/dates";
import { deleteEntryAction } from "../actions";

export function EntryList({ entries, timeZone }: { entries: TimeEntryListItem[]; timeZone: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const fmt = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });
  return (
    <ul className="divide-y rounded-card border bg-card">
      {entries.map((entry) => (
        <li key={entry.id} className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              <Badge className="bg-tint-sand text-tint-sand-foreground">{t(`time.categories.${entry.category}`)}</Badge>
              {entry.task ? ` Â· ${entry.task.title}` : ""}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {fmt.format(new Date(entry.started_at))}
              {entry.description ? ` Â· ${entry.description}` : ""}
            </p>
          </div>
          <span className="font-mono text-sm tabular-nums">{formatDuration(elapsedSeconds(entry, new Date()))}</span>
          <ConfirmAction
            action={deleteEntryAction}
            fields={{ id: entry.id }}
            title={t("time.deleteTitle")}
            body={t("time.deleteBody")}
            confirmLabel={t("common.delete")}
            trigger={
              <Button variant="ghost" size="icon" aria-label={t("common.delete")}>
                <Trash2 className="size-4" />
              </Button>
            }
          />
        </li>
      ))}
    </ul>
  );
}
