"use client";

import { useLocale } from "next-intl";
import { formatMoney } from "@/lib/utils/money";
import { cn } from "@/lib/utils";

export function Money({
  amount,
  currency = "VND",
  className,
  signed,
}: {
  amount: number;
  currency?: string;
  className?: string;
  signed?: boolean;
}) {
  const locale = useLocale();
  const text = formatMoney(Math.abs(amount), locale, currency);
  const sign = amount < 0 ? "-" : signed && amount > 0 ? "+" : "";
  return (
    <span className={cn("font-numeric tabular-nums", className)}>
      {sign}
      {text}
    </span>
  );
}
