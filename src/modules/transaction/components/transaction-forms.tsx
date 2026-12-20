"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { MoneyInput } from "@/components/shared/money-input";
import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { CategoryRow, WalletRow } from "@/types/database";
import {
  createTransactionAction,
  createTransferAction,
  updateTransactionAction,
  updateTransferAction,
} from "../actions";
import type { TransactionListItem } from "../services/transaction-service";

type WalletOption = Pick<WalletRow, "id" | "name"> & { archived_at?: string | null };
type CategoryOption = Pick<CategoryRow, "id" | "name" | "kind" | "system_key"> & { archived_at?: string | null };

export type RefundTarget = {
  id: string;
  walletId: string;
  amount: number;
  description: string | null;
};

export function categoryLabel(
  t: (key: string) => string,
  has: (key: string) => boolean,
  category: { name: string; system_key: string | null },
) {
  const key = category.system_key ? `transactions.categories.${category.system_key}` : null;
  return key && has(key) ? t(key) : category.name;
}

export function TransactionForm({
  wallets,
  categories,
  today,
  transaction,
  refundOf,
  onDone,
  debtPurchase = false,
  fixedDate = false,
}: {
  wallets: WalletOption[];
  categories: CategoryOption[];
  today: string;
  debtPurchase?: boolean;
  fixedDate?: boolean;
  transaction?: TransactionListItem;
  refundOf?: RefundTarget;
  onDone?: () => void;
}) {
  const t = useTranslations();
  const isEdit = Boolean(transaction);
  const isRefund = Boolean(refundOf);
  const initialType: "expense" | "income" = transaction
    ? transaction.type === "income"
      ? "income"
      : "expense"
    : isRefund
      ? "income"
      : "expense";
  const [type, setType] = useState<"expense" | "income">(initialType);

  const availableWallets = wallets.filter((w) => !w.archived_at || w.id === transaction?.wallet_id);
  const refundWalletActive = refundOf ? availableWallets.some((w) => w.id === refundOf.walletId) : false;
  const options = categories.filter((c) => c.kind === type && (!c.archived_at || c.id === transaction?.category_id));

  if (availableWallets.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("transactions.noWallets")}</p>;
  }

  return (
    <ActionForm
      action={isEdit ? updateTransactionAction : createTransactionAction}
      submitLabel={isEdit ? t("common.save") : isRefund ? t("transactions.refund") : t("common.add")}
      idempotent={!isEdit}
      onSuccess={onDone}
    >
      {transaction ? <input type="hidden" name="id" value={transaction.id} /> : null}
      {refundOf ? (
        <>
          <input type="hidden" name="type" value="income" />
          <input type="hidden" name="refundOfId" value={refundOf.id} />
        </>
      ) : null}
      {debtPurchase ? <input type="hidden" name="type" value="expense" /> : null}
      {!isEdit && !isRefund && !debtPurchase ? (
        <div role="radiogroup" aria-label={t("common.type")} className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(["expense", "income"] as const).map((value) => (
            <label
              key={value}
              className={cn(
                "cursor-pointer rounded-md px-3 py-2 text-center text-sm font-medium transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                type === value ? "bg-secondary text-secondary-foreground" : "text-muted-foreground",
              )}
            >
              <input
                type="radio"
                name="type"
                value={value}
                checked={type === value}
                onChange={() => setType(value)}
                className="sr-only"
              />
              {t(`transactions.types.${value}`)}
            </label>
          ))}
        </div>
      ) : null}
      <Field name="amount" label={t("common.amount")}>
        <MoneyInput name="amount" defaultValue={transaction?.amount ?? refundOf?.amount} />
      </Field>
      <Field name="walletId" label={t("transactions.wallet")}>
        <NativeSelect
          id="walletId"
          name="walletId"
          required
          defaultValue={
            transaction?.wallet_id ?? (refundWalletActive ? refundOf?.walletId : undefined) ?? availableWallets[0]?.id
          }
        >
          {availableWallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="categoryId" label={t("transactions.category")}>
        <NativeSelect id="categoryId" name="categoryId" key={type} defaultValue={transaction?.category_id ?? ""}>
          <option value="">{t("transactions.uncategorized")}</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {categoryLabel(t as never, t.has as never, c)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="occurredOn" label={t("common.date")}>
        {debtPurchase || fixedDate ? (
          <Input id="occurredOn" name="occurredOn" type="date" value={today} readOnly />
        ) : (
          <Input
            id="occurredOn"
            name="occurredOn"
            type="date"
            defaultValue={transaction?.occurred_on ?? today}
            required
          />
        )}
      </Field>
      <Field name="description" label={t("common.description")}>
        <Input
          id="description"
          name="description"
          maxLength={200}
          defaultValue={transaction?.description ?? refundOf?.description ?? ""}
          autoComplete="off"
        />
      </Field>
      <Field name="note" label={t("common.note")}>
        <Input id="note" name="note" maxLength={1000} defaultValue={transaction?.note ?? ""} autoComplete="off" />
      </Field>
    </ActionForm>
  );
}

export function TransferForm({
  wallets,
  today,
  transfer,
  onDone,
}: {
  wallets: WalletOption[];
  today: string;
  transfer?: NonNullable<TransactionListItem["transfer"]>;
  onDone?: () => void;
}) {
  const t = useTranslations();
  const availableWallets = wallets.filter(
    (w) => !w.archived_at || w.id === transfer?.from_wallet_id || w.id === transfer?.to_wallet_id,
  );
  if (availableWallets.length < 2) {
    return <p className="text-sm text-muted-foreground">{t("transactions.noWallets")}</p>;
  }
  return (
    <ActionForm
      action={transfer ? updateTransferAction : createTransferAction}
      submitLabel={transfer ? t("common.save") : t("transactions.newTransfer")}
      idempotent={!transfer}
      onSuccess={onDone}
    >
      {transfer ? <input type="hidden" name="id" value={transfer.id} /> : null}
      <Field name="amount" label={t("common.amount")}>
        <MoneyInput name="amount" defaultValue={transfer?.amount} />
      </Field>
      <Field name="fromWalletId" label={t("transactions.fromWallet")}>
        <NativeSelect
          id="fromWalletId"
          name="fromWalletId"
          required
          defaultValue={transfer?.from_wallet_id ?? availableWallets[0].id}
        >
          {availableWallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="toWalletId" label={t("transactions.toWallet")}>
        <NativeSelect
          id="toWalletId"
          name="toWalletId"
          required
          defaultValue={transfer?.to_wallet_id ?? availableWallets[1].id}
        >
          {availableWallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="occurredOn" label={t("common.date")}>
        <Input id="occurredOn" name="occurredOn" type="date" defaultValue={transfer?.occurred_on ?? today} required />
      </Field>
      <Field name="note" label={t("common.note")}>
        <Input id="note" name="note" maxLength={1000} defaultValue={transfer?.note ?? ""} autoComplete="off" />
      </Field>
    </ActionForm>
  );
}
