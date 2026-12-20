import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { daysIn, visibleRange } from "@/modules/calendar/utils/grid";

export async function WeekStrip({ today, weekStartsOn }: { today: string; weekStartsOn: number }) {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("nav")]);
  const intlLocale = locale === "vi" ? "vi-VN" : "en-US";
  const weekday = new Intl.DateTimeFormat(intlLocale, { weekday: "short", timeZone: "UTC" });
  const fullDate = new Intl.DateTimeFormat(intlLocale, { dateStyle: "full", timeZone: "UTC" });
  const dates = daysIn(visibleRange(today, "week", weekStartsOn));

  return (
    <nav aria-label={t("calendar")} className="overflow-x-auto p-1">
      <ul className="grid min-w-[17.5rem] max-w-[30rem] grid-cols-7">
        {dates.map((day) => {
          const date = new Date(`${day}T12:00:00Z`);
          return (
            <li key={day} className="flex justify-center">
              <Link
                href={{ pathname: "/calendar", query: { view: "day", date: day } }}
                aria-label={fullDate.format(date)}
                aria-current={day === today ? "date" : undefined}
                className="group flex flex-col items-center gap-2 rounded-full pb-0.5 text-xs"
              >
                <span className={day === today ? "font-semibold" : "text-muted-foreground"}>
                  {weekday.format(date)}
                </span>
                <span className={cn(
                  "grid size-10 place-items-center sm:size-11 rounded-full font-numeric text-sm font-semibold tabular-nums",
                  day === today ? "bg-action text-action-foreground" : "bg-card group-hover:bg-accent",
                )}>
                  {date.getUTCDate()}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
