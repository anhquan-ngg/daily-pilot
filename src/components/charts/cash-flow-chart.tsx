"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLocale, useTranslations } from "next-intl";
import { formatMoney } from "@/lib/utils/money";

type Point = { day: string; income: number; expense: number };

function compact(value: number, locale: string) {
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function CashFlowChart({ data }: { data: Point[] }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const hasData = data.some((d) => d.income > 0 || d.expense > 0);
  const label = (day: string) => day.slice(5).replace("-", "/");

  if (!hasData) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{t("noSpending")}</p>;
  }
  return (
    <figure className="space-y-4" aria-label={t("cashFlow")}>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <span aria-hidden className="size-2 rounded-xs bg-chart-3" />
          {t("income")}
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="size-2 rounded-xs bg-chart-2" />
          {t("expense")}
        </span>
      </figcaption>
      <div className="h-64 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="day"
              tickFormatter={label}
              tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
              minTickGap={24}
              axisLine={{ stroke: "var(--border)" }}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v: number) => compact(v, locale)}
              tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
              width={48}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: "var(--muted)" }}
              formatter={(value, name) => [
                formatMoney(Number(value ?? 0), locale),
                name === "income" ? t("income") : t("expense"),
              ]}
              contentStyle={{
                backgroundColor: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                color: "var(--popover-foreground)",
                fontVariantNumeric: "tabular-nums",
              }}
              itemStyle={{ color: "var(--popover-foreground)" }}
            />
            <Bar dataKey="income" fill="var(--chart-3)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="expense" fill="var(--chart-2)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
