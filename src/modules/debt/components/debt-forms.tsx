"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { Money } from "@/components/shared/money";
import { MoneyInput } from "@/components/shared/money-input";
import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import { parseMoneyInput } from "@/lib/utils/money";
import { POSTING_FREQUENCIES, RATE_PERIODS } from "@/modules/interest/schemas/interest";
import type { DebtOverviewRow } from "@/types/database";
import { createDebtAction, createRepaymentAction, setDebtTermsAction, updateDebtAction } from "../actions";
import { COMPOUNDING, DEBT_TYPES } from "../schemas/debt";

export type RepaymentSource = { id: string; name: string; balance: number };

function TermsFields({ debt, monthlyOnly = false }: { debt?: DebtOverviewRow; monthlyOnly?: boolean }) {
  const t = useTranslations();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field name="rate" label={t("interest.rate")}>
        <Input id="rate" name="rate" inputMode="decimal" defaultValue={debt?.rate ?? 0} required />
      </Field>
      <Field name="ratePeriod" label={t("interest.ratePeriod")}>
        <NativeSelect id="ratePeriod" name="ratePeriod" defaultValue={debt?.rate_period ?? "annual"}>
          {RATE_PERIODS.map((p) => (
            <option key={p} value={p}>
              {t(`interest.periods.${p}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="compounding" label={t("debts.method")}>
        <NativeSelect id="compounding" name="compounding" defaultValue={debt?.compounding ?? "simple"}>
          {COMPOUNDING.map((c) => (
            <option key={c} value={c}>
              {t(`debts.methods.${c}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="postingFrequency" label={t("debts.frequency")}>
        <NativeSelect id="postingFrequency" name="postingFrequency" defaultValue={debt?.posting_frequency ?? "monthly"}>
          {POSTING_FREQUENCIES.filter((p) => !monthlyOnly || p === "monthly").map((p) => (
            <option key={p} value={p}>
              {t(`interest.frequencies.${p}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </div>
  );
}

export function DebtForm({ today }: { today: string }) {
  const t = useTranslations();
  const [grace, setGrace] = useState(false);
  return (
    <ActionForm action={createDebtAction} submitLabel={t("common.save")}>
      <Field name="name" label={t("debts.name")}>
        <Input id="name" name="name" maxLength={80} required />
      </Field>
      <Field name="type" label={t("debts.type")}>
        <NativeSelect id="type" name="type">
          {DEBT_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`wallets.types.${type}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="openingDebt" label={t("debts.openingDebt")}>
          <MoneyInput name="openingDebt" defaultValue={0} />
        </Field>
        <Field name="openedOn" label={t("debts.openedOn")}>
          <Input id="openedOn" name="openedOn" type="date" defaultValue={today} max={today} required />
        </Field>
        <Field name="creditor" label={t("debts.creditor")}>
          <Input id="creditor" name="creditor" maxLength={120} />
        </Field>
        <Field name="creditLimit" label={t("debts.creditLimit")}>
          <MoneyInput name="creditLimit" required={false} />
        </Field>
        <Field name="statementDay" label={t("debts.statementDay")}>
          <Input id="statementDay" name="statementDay" type="number" min={1} max={31} defaultValue={31} required />
        </Field>
        <Field name="dueDay" label={t("debts.dueDay")}>
          <Input id="dueDay" name="dueDay" type="number" min={1} max={31} defaultValue={15} required />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input name="grace" type="checkbox" value="true" checked={grace} onChange={(e) => setGrace(e.target.checked)} />
        {t("debts.grace")}
      </label>
      <TermsFields monthlyOnly={grace} />
    </ActionForm>
  );
}

export function DebtTermsForm({ today, debt }: { today: string; debt: DebtOverviewRow }) {
  const t = useTranslations();
  return (
    <ActionForm action={setDebtTermsAction} submitLabel={t("common.save")}>
      <input name="walletId" type="hidden" value={debt.wallet_id} />
      <Field name="effectiveFrom" label={t("interest.effectiveFrom")}>
        <Input id="effectiveFrom" name="effectiveFrom" type="date" defaultValue={today} max={today} required />
      </Field>
      <TermsFields debt={debt} monthlyOnly={debt.grace_if_paid_in_full} />
    </ActionForm>
  );
}

export function DebtMetadataForm({ debt }: { debt: DebtOverviewRow }) {
  const t = useTranslations();
  return (
    <ActionForm action={updateDebtAction} submitLabel={t("common.save")}>
      <input name="walletId" type="hidden" value={debt.wallet_id} />
      <Field name="creditor" label={t("debts.creditor")}>
        <Input id="creditor" name="creditor" maxLength={120} defaultValue={debt.creditor ?? ""} />
      </Field>
      <Field name="creditLimit" label={t("debts.creditLimit")}>
        <MoneyInput name="creditLimit" defaultValue={debt.credit_limit ?? undefined} required={false} />
      </Field>
    </ActionForm>
  );
}

const parsePart = (value: string) => (value === "0" ? 0 : parseMoneyInput(value));

export function RepaymentForm({
  debt,
  sources,
  today,
}: {
  debt: DebtOverviewRow;
  sources: RepaymentSource[];
  today: string;
}) {
  const t = useTranslations("debts");
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? "");
  const [total, setTotal] = useState("");
  const [principal, setPrincipal] = useState("0");
  const [interest, setInterest] = useState("0");
  const source = sources.find((item) => item.id === sourceId);
  const totalAmount = parseMoneyInput(total);
  const principalAmount = parsePart(principal);
  const interestAmount = parsePart(interest);
  const principalLeft = Number(debt.principal) - (principalAmount ?? 0);
  const interestLeft = Number(debt.charged_interest) - (interestAmount ?? 0);
  const matches =
    totalAmount !== null &&
    principalAmount !== null &&
    interestAmount !== null &&
    BigInt(totalAmount) === BigInt(principalAmount) + BigInt(interestAmount);
  const warning = !matches
    ? "splitMismatch"
    : principalAmount > Math.max(0, Number(debt.principal)) ||
        interestAmount > Math.max(0, Number(debt.charged_interest))
      ? "splitExceeds"
      : !source || source.balance < totalAmount
        ? "sourceInsufficient"
        : null;
  return (
    <ActionForm
      action={createRepaymentAction}
      idempotent
      submitDisabled={warning !== null}
      submitLabel={t("confirmRepayment")}
    >
      <input name="debtWalletId" type="hidden" value={debt.wallet_id} />
      <input name="occurredOn" type="hidden" value={today} />
      <p className="text-sm text-muted-foreground">{t("repaymentDate", { date: today })}</p>
      <Field name="sourceWalletId" label={t("source")}>
        <NativeSelect
          id="sourceWalletId"
          name="sourceWalletId"
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
          required
        >
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {source ? (
        <p className="text-sm text-muted-foreground">
          {t("available")} <Money amount={source.balance} />
        </p>
      ) : null}
      <Field name="amount" label={t("repaymentAmount")}>
        <MoneyInput name="amount" onValueChange={setTotal} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="principal" label={t("principal")}>
          <MoneyInput name="principal" defaultValue={0} onValueChange={setPrincipal} />
        </Field>
        <Field name="interest" label={t("chargedInterest")}>
          <MoneyInput name="interest" defaultValue={0} onValueChange={setInterest} />
        </Field>
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-1 text-sm" aria-live="polite">
        <dt>{t("remainingPrincipal")}</dt>
        <dd>
          <Money amount={principalLeft} />
        </dd>
        <dt>{t("remainingInterest")}</dt>
        <dd>
          <Money amount={interestLeft} />
        </dd>
      </dl>
      {warning && total ? (
        <p className="text-sm text-destructive" role="status">
          {t(warning)}
        </p>
      ) : null}
      <Field name="note" label={t("note")}>
        <Input id="note" name="note" maxLength={1000} />
      </Field>
    </ActionForm>
  );
}
