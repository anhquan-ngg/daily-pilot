import { getLocale } from "next-intl/server";
import { cn } from "@/lib/utils";
import { BreakdownList, type BreakdownItem } from "./breakdown-list";

const fills = [
  "border-chart-mark bg-chart-1 text-chart-1-foreground dark:border-transparent",
  "border-transparent bg-chart-2 text-chart-2-foreground",
  "border-transparent bg-chart-3 text-chart-3-foreground",
  "border-transparent bg-chart-4 text-chart-4-foreground",
  "border-transparent bg-chart-5 text-chart-5-foreground",
];

export async function PillBarChart({ items }: { items: BreakdownItem[] }) {
  const locale = await getLocale();
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (items.length > fills.length || total <= 0 || items.some((item) => item.value < 0)) {
    return <BreakdownList items={items} />;
  }

  return (
    <div className="@container">
      <div className="@min-[15rem]:hidden">
        <BreakdownList items={items} />
      </div>
      <ul className="hidden gap-2 @min-[15rem]:grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item, index) => {
          const share = item.value / total;
          const label = percent.format(share);
          const fits = share >= 0.25 && items.length < 5;
          return (
            <li key={item.key} className="flex min-w-0 flex-col items-center gap-2 text-center text-xs">
              <div aria-hidden className="flex h-32 w-full max-w-16 flex-col justify-end rounded-full bg-muted">
                <div
                  className={cn(
                    "flex shrink-0 items-end justify-center rounded-full border font-numeric font-semibold tabular-nums",
                    fits && "pb-2",
                    fills[index],
                  )}
                  style={{ height: `${share * 100}%`, visibility: share === 0 ? "hidden" : undefined }}
                >
                  {fits ? label : null}
                </div>
              </div>
              <span className="w-full font-semibold [overflow-wrap:anywhere]">{item.label}</span>
              <span className="w-full text-muted-foreground [overflow-wrap:anywhere]">{item.display}</span>
              <span className={fits ? "sr-only" : "font-numeric text-muted-foreground tabular-nums"}>{label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
