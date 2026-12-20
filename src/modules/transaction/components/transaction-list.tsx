"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmAction } from "@/components/shared/confirm-delete";
import { FormDialog } from "@/components/shared/form-dialog";
import { Money } from "@/components/shared/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CategoryRow, WalletRow } from "@/types/database";
import { deleteTransactionAction } from "../actions";
import type { TransactionListItem } from "../services/transaction-service";
import { TransactionForm, TransferForm } from "./transaction-forms";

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
  wallets = [],
  debtWalletIds = [],
  categories = [],
  today = "",
}: {
  items: TransactionListItem[];
  currency?: string;
  readOnly?: boolean;
  wallets?: Pick<WalletRow, "id" | "name" | "archived_at">[];
  debtWalletIds?: string[];
  categories?: Pick<CategoryRow, "id" | "name" | "kind" | "system_key" | "archived_at">[];
  today?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const managed = new Set(debtWalletIds);
  const standardWallets = wallets.filter((wallet) => !managed.has(wallet.id));

  const categoryLabel = (category: NonNullable<TransactionListItem["category"]>) => {
    const key = category.system_key ? `transactions.categories.${category.system_key}` : "";
    return key && t.has(key) ? t(key) : category.name;
  };

  const title = (item: TransactionListItem) => {
    if (item.debt_repayment_id) return t("transactions.debtPayment");
    if (item.interest_posting_id && item.type === "expense") return t("transactions.interestReversal");
    if (item.description) return item.description;
    if (item.type === "transfer_in" || item.type === "transfer_out") return t(`transactions.types.${item.type}`);
    return item.category ? categoryLabel(item.category) : t("transactions.uncategorized");
  };

  return (
    <ul className="@container/transactions divide-y rounded-card border bg-card">
      {items.map((item) => {
        const isTransfer = item.type === "transfer_in" || item.type === "transfer_out";
        const Icon = isTransfer ? ArrowLeftRight : item.signed_amount > 0 ? ArrowDownLeft : ArrowUpRight;
        const isSystem =
          item.interest_posting_id !== null || item.debt_charge_id !== null || item.debt_repayment_id !== null;
        const isDebtPurchase = managed.has(item.wallet_id);
        const refundWallets = isDebtPurchase
          ? wallets.filter((w) => w.id === item.wallet_id && !w.archived_at)
          : standardWallets;
        const canEdit =
          !isSystem && !isDebtPurchase && standardWallets.length > 0 && (!isTransfer || item.transfer !== null);
        const canRefund = !isSystem && item.type === "expense" && refundWallets.length > 0 && today !== "";
        return (
          <li key={item.id} className={cn(
            "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-2 px-3 py-3 sm:px-4",
            readOnly
              ? "@min-[28rem]/transactions:grid-cols-[auto_minmax(0,1fr)_minmax(0,45%)]"
              : "@min-[36rem]/transactions:grid-cols-[auto_minmax(0,1fr)_minmax(0,36%)_auto]",
          )}>
            <span
              className={cn(
                "flex items-center justify-center self-start pt-0.5",
                isTransfer
                  ? "text-muted-foreground"
                  : item.signed_amount > 0
                    ? "text-success"
                    : "text-destructive",
              )}
            >
              <Icon aria-hidden className="size-4" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">{title(item)}</p>
                {item.refund_of_id ? (
                  <Badge variant="secondary" className="shrink-0">
                    {t("transactions.refundBadge")}
                  </Badge>
                ) : null}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {formatDay(item.occurred_on, locale)} Â· {item.wallet?.name}
              </p>
              {item.category && item.description ? (
                <Badge className="mt-1 max-w-full bg-tint-sand text-tint-sand-foreground">
                  <span className="truncate">{categoryLabel(item.category)}</span>
                </Badge>
              ) : null}
            </div>
            <Money
              amount={item.signed_amount}
              currency={currency}
              signed
              className={cn(
                "col-start-2 min-w-0 text-sm font-semibold [overflow-wrap:anywhere]",
                readOnly
                  ? "@min-[28rem]/transactions:col-start-auto @min-[28rem]/transactions:text-right"
                  : "@min-[36rem]/transactions:col-start-auto @min-[36rem]/transactions:text-right",
                !isTransfer && (item.signed_amount > 0 ? "text-success" : "text-foreground"),
              )}
            />
            {readOnly || isSystem ? null : (
              <div className="col-start-2 flex flex-wrap items-center justify-end gap-0.5 @min-[36rem]/transactions:col-start-auto">
                {canRefund ? (
                  <FormDialog
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("transactions.refund")}
                        title={t("transactions.refund")}
                      >
                        <RotateCcw className="size-4" />
                      </Button>
                    }
                    title={t("transactions.refundTitle")}
                  >
                    {
                      <TransactionForm
                        wallets={refundWallets}
                        fixedDate={isDebtPurchase}
                        categories={categories}
                        today={today}
                        refundOf={{
                          id: item.id,
                          walletId: item.wallet_id,
                          amount: item.amount,
                          description: item.description,
                        }}
                      />
                    }
                  </FormDialog>
                ) : null}
                {canEdit ? (
                  <FormDialog
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={t("common.edit")} title={t("common.edit")}>
                        <Pencil className="size-4" />
                      </Button>
                    }
                    title={isTransfer ? t("transactions.editTransfer") : t("transactions.edit")}
                  >
                    {isTransfer && item.transfer ? (
                      <TransferForm wallets={standardWallets} today={today} transfer={item.transfer} />
                    ) : (
                      <TransactionForm
                        wallets={standardWallets}
                        categories={categories}
                        today={today}
                        transaction={item}
                      />
                    )}
                  </FormDialog>
                ) : null}
                {isDebtPurchase ? null : (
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
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
