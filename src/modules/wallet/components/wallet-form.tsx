"use client";

import { useTranslations } from "next-intl";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { MoneyInput } from "@/components/shared/money-input";
import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import { defaultRecordColor } from "@/config/colors";
import type { WalletRow } from "@/types/database";
import { createWalletAction, updateWalletAction } from "../actions";
import { WALLET_TYPES, WALLET_UPDATE_TYPES } from "../schemas/wallet";

export function WalletForm({ wallet, onDone }: { wallet?: WalletRow; onDone?: () => void }) {
  const t = useTranslations();
  const types = wallet?.type === "pay_later" ? WALLET_UPDATE_TYPES : WALLET_TYPES;
  return (
    <ActionForm
      action={wallet ? updateWalletAction : createWalletAction}
      submitLabel={wallet ? t("common.save") : t("common.create")}
      onSuccess={onDone}
    >
      {wallet ? <input type="hidden" name="id" value={wallet.id} /> : null}
      <Field name="name" label={t("common.name")}>
        <Input id="name" name="name" required maxLength={80} defaultValue={wallet?.name} autoComplete="off" />
      </Field>
      <Field name="type" label={t("common.type")}>
        <NativeSelect id="type" name="type" defaultValue={wallet?.type ?? "cash"}>
          {types.map((type) => (
            <option key={type} value={type}>
              {t(`wallets.types.${type}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {wallet ? null : (
        <Field name="openingBalance" label={t("wallets.openingBalance")} hint={t("wallets.openingBalanceHint")}>
          <MoneyInput name="openingBalance" required={false} allowNegative defaultValue="0" />
        </Field>
      )}
      <Field name="color" label={t("wallets.color")}>
        <Input
          id="color"
          name="color"
          type="color"
          defaultValue={wallet?.color ?? defaultRecordColor}
          className="h-10 w-20 p-1"
        />
      </Field>
      <Field name="description" label={t("common.description")}>
        <Input id="description" name="description" maxLength={500} defaultValue={wallet?.description ?? ""} />
      </Field>
    </ActionForm>
  );
}
