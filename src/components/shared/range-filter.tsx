"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, usePathname } from "@/i18n/navigation";
import type { DateRange, RangePreset } from "@/lib/utils/dates";
import { cn } from "@/lib/utils";

const PRESETS = ["today", "week", "month", "year"] as const;

export function RangeFilter({ preset, range }: { preset: RangePreset; range: DateRange }) {
  const t = useTranslations("ranges");
  const tc = useTranslations("common");
  const pathname = usePathname();
  const [custom, setCustom] = useState(preset === "custom");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex flex-wrap rounded-tile border bg-card p-0.5" role="group">
        {PRESETS.map((value) => (
          <Link
            key={value}
            href={{ pathname, query: { range: value } }}
            aria-current={preset === value ? "true" : undefined}
            onClick={() => setCustom(false)}
            className={cn(
              "rounded-full px-2.5 py-1 text-sm motion-safe:transition-colors",
              preset === value ? "bg-accent font-semibold text-accent-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(value)}
          </Link>
        ))}
        <button
          type="button"
          aria-pressed={custom || preset === "custom"}
          onClick={() => setCustom((v) => !v)}
          className={cn(
            "rounded-full px-2.5 py-1 text-sm motion-safe:transition-colors",
            custom || preset === "custom"
              ? "bg-accent font-semibold text-accent-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t("custom")}
        </button>
      </div>
      {custom ? (
        <form className="flex flex-wrap items-center gap-2" action={pathname} method="get">
          <input type="hidden" name="range" value="custom" />
          <Input
            type="date"
            name="from"
            defaultValue={range.from}
            aria-label={tc("from")}
            className="w-auto"
            required
          />
          <Input type="date" name="to" defaultValue={range.to} aria-label={tc("to")} className="w-auto" required />
          <Button type="submit" variant="secondary">
            {tc("filter")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
