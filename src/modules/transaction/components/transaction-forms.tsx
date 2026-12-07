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
import { createTransactionAction, createTransferAction } from "../actions";

type WalletOption = Pick<WalletRow, "id" | "name">;
type CategoryOption = Pick<CategoryRow, "id" | "name" | "kind" | "system_key">;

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
  onDone,
}: {
  wallets: WalletOption[];
  categories: CategoryOption[];
  today: string;
  onDone?: () => void;
}) {
  const t = useTranslations();
  const [type, setType] = useState<"expense" | "income">("expense");
  const options = categories.filter((c) => c.kind === type);

  if (wallets.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("transactions.noWallets")}</p>;
  }

  return (
    <ActionForm action={createTransactionAction} submitLabel={t("common.add")} idempotent onSuccess={onDone}>
      <div role="radiogroup" aria-label={t("common.type")} className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {(["expense", "income"] as const).map((value) => (
          <label
            key={value}
            className={cn(
              "cursor-pointer rounded-md px-3 py-2 text-center text-sm font-medium transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              type === value ? "bg-background shadow-sm" : "text-muted-foreground",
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
      <Field name="amount" label={t("common.amount")}>
        <MoneyInput name="amount" />
      </Field>
      <Field name="walletId" label={t("transactions.wallet")}>
        <NativeSelect id="walletId" name="walletId" required defaultValue={wallets[0]?.id}>
          {wallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="categoryId" label={t("transactions.category")}>
        <NativeSelect id="categoryId" name="categoryId" key={type} defaultValue="">
          <option value="">{t("transactions.uncategorized")}</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {categoryLabel(t as never, t.has as never, c)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="occurredOn" label={t("common.date")}>
        <Input id="occurredOn" name="occurredOn" type="date" defaultValue={today} required />
      </Field>
      <Field name="description" label={t("common.description")}>
        <Input id="description" name="description" maxLength={200} autoComplete="off" />
      </Field>
    </ActionForm>
  );
}

export function TransferForm({
  wallets,
  today,
  onDone,
}: {
  wallets: WalletOption[];
  today: string;
  onDone?: () => void;
}) {
  const t = useTranslations();
  if (wallets.length < 2) {
    return <p className="text-sm text-muted-foreground">{t("transactions.noWallets")}</p>;
  }
  return (
    <ActionForm action={createTransferAction} submitLabel={t("transactions.newTransfer")} idempotent onSuccess={onDone}>
      <Field name="amount" label={t("common.amount")}>
        <MoneyInput name="amount" />
      </Field>
      <Field name="fromWalletId" label={t("transactions.fromWallet")}>
        <NativeSelect id="fromWalletId" name="fromWalletId" required defaultValue={wallets[0].id}>
          {wallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="toWalletId" label={t("transactions.toWallet")}>
        <NativeSelect id="toWalletId" name="toWalletId" required defaultValue={wallets[1].id}>
          {wallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="occurredOn" label={t("common.date")}>
        <Input id="occurredOn" name="occurredOn" type="date" defaultValue={today} required />
      </Field>
      <Field name="note" label={t("common.note")}>
        <Input id="note" name="note" maxLength={1000} autoComplete="off" />
      </Field>
    </ActionForm>
  );
}
