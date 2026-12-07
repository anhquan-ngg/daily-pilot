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
    <div role="img" aria-label={t("cashFlow")} className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="day"
            tickFormatter={label}
            tick={{ fontSize: 11 }}
            minTickGap={24}
            stroke="var(--muted-foreground)"
          />
          <YAxis
            tickFormatter={(v: number) => compact(v, locale)}
            tick={{ fontSize: 11 }}
            width={48}
            stroke="var(--muted-foreground)"
          />
          <Tooltip
            formatter={(value, name) => [
              formatMoney(Number(value ?? 0), locale),
              name === "income" ? t("income") : t("expense"),
            ]}
            contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }}
          />
          <Bar dataKey="income" fill="var(--success)" radius={[3, 3, 0, 0]} />
          <Bar dataKey="expense" fill="var(--destructive)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
