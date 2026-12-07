"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmAction } from "@/components/shared/confirm-delete";
import { Money } from "@/components/shared/money";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { deleteTransactionAction } from "../actions";
import type { TransactionListItem } from "../services/transaction-service";

export type TransferNames = Record<string, { from: string; to: string }>;

function formatDay(date: string, locale: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

export function TransactionList({
  items,
  currency = "VND",
  readOnly = false,
}: {
  items: TransactionListItem[];
  currency?: string;
  readOnly?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();

  const title = (item: TransactionListItem) => {
    if (item.description) return item.description;
    if (item.type === "transfer_in" || item.type === "transfer_out") return t(`transactions.types.${item.type}`);
    if (item.category) {
      const key = item.category.system_key ? `transactions.categories.${item.category.system_key}` : "";
      return key && t.has(key) ? t(key) : item.category.name;
    }
    return t("transactions.uncategorized");
  };

  return (
    <ul className="divide-y rounded-xl border bg-card">
      {items.map((item) => {
        const isTransfer = item.type === "transfer_in" || item.type === "transfer_out";
        const Icon = isTransfer ? ArrowLeftRight : item.signed_amount > 0 ? ArrowDownLeft : ArrowUpRight;
        return (
          <li key={item.id} className="flex items-center gap-3 px-4 py-3">
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full",
                isTransfer
                  ? "bg-primary/10 text-primary"
                  : item.signed_amount > 0
                    ? "bg-success/15 text-success"
                    : "bg-destructive/10 text-destructive",
              )}
            >
              <Icon aria-hidden className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{title(item)}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDay(item.occurred_on, locale)} · {item.wallet?.name}
              </p>
            </div>
            <Money
              amount={item.signed_amount}
              currency={currency}
              signed
              className={cn(
                "text-sm font-semibold",
                !isTransfer && (item.signed_amount > 0 ? "text-success" : "text-foreground"),
              )}
            />
            {readOnly ? null : (
              <ConfirmAction
                action={deleteTransactionAction}
                fields={{ id: item.id, transferId: item.transfer_id ?? "" }}
                title={t("transactions.deleteTitle")}
                body={isTransfer ? t("transactions.deleteTransferBody") : t("transactions.deleteBody")}
                confirmLabel={t("common.delete")}
                trigger={
                  <Button variant="ghost" size="icon" aria-label={t("common.delete")}>
                    <Trash2 className="size-4" />
                  </Button>
                }
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
