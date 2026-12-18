import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { DebtMetadataValues, DebtTermsValues, DebtValues, RepaymentValues } from "../schemas/debt";

type Client = SupabaseClient<Database>;

export function createDebt(client: Client, v: DebtValues) {
  return client.rpc("create_debt_account", {
    p_name: v.name,
    p_type: v.type,
    p_opening_debt: v.openingDebt,
    p_creditor: v.creditor ?? null,
    p_credit_limit: v.creditLimit ?? null,
    p_opened_on: v.openedOn,
    p_statement_day: v.statementDay,
    p_due_day: v.dueDay,
    p_grace: v.grace,
    p_rate: v.rate,
    p_rate_period: v.ratePeriod,
    p_compounding: v.compounding,
    p_posting_frequency: v.postingFrequency,
  });
}

export function updateDebt(client: Client, v: DebtMetadataValues) {
  return client.rpc("update_debt_account", {
    p_wallet_id: v.walletId,
    p_creditor: v.creditor ?? null,
    p_credit_limit: v.creditLimit ?? null,
  });
}

export function setDebtTerms(client: Client, v: DebtTermsValues) {
  return client.rpc("set_debt_terms", {
    p_wallet_id: v.walletId,
    p_effective_from: v.effectiveFrom,
    p_rate: v.rate,
    p_rate_period: v.ratePeriod,
    p_compounding: v.compounding,
    p_posting_frequency: v.postingFrequency,
  });
}

export function createRepayment(client: Client, v: RepaymentValues) {
  return client.rpc("create_debt_repayment", {
    p_source_wallet_id: v.sourceWalletId,
    p_debt_wallet_id: v.debtWalletId,
    p_amount: v.amount,
    p_principal: v.principal,
    p_interest: v.interest,
    p_occurred_on: v.occurredOn,
    p_note: v.note ?? null,
    p_idempotency_key: v.idempotencyKey,
  });
}

export function reverseRepayment(client: Client, id: string) {
  return client.rpc("reverse_debt_repayment", { p_id: id });
}

/** `true` only when the call succeeded and no statement or interest period is still waiting to be posted. */
export async function catchUpDebts(client: Client): Promise<boolean> {
  try {
    const { data, error } = await client.rpc("catch_up_debts");
    return !error && data[0]?.pending === false;
  } catch {
    return false;
  }
}

export async function listDebtWalletIds(client: Client) {
  const { data, error } = await client.from("debt_accounts").select("wallet_id");
  if (error) throw error;
  return data.map((row) => row.wallet_id);
}

export async function listDebts(client: Client) {
  const { data, error } = await client.rpc("debt_overview");
  if (error) throw error;
  return data;
}

export async function listRepaymentSources(client: Client) {
  const { data, error } = await client.rpc("debt_repayment_sources");
  if (error) throw error;
  return data.map((row) => ({ ...row, balance: Number(row.balance) }));
}

export const REPAYMENT_PAGE_SIZE = 20;

export async function getDebtHistory(client: Client, walletId: string, repaymentPage = 1) {
  const from = (Math.max(1, repaymentPage) - 1) * REPAYMENT_PAGE_SIZE;
  const [statements, repayments, charges, terms] = await Promise.all([
    client.rpc("debt_statements", { p_wallet_id: walletId }),
    client
      .from("debt_repayments")
      .select("*", { count: "exact" })
      .eq("debt_wallet_id", walletId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + REPAYMENT_PAGE_SIZE - 1),
    client
      .from("debt_interest_charges")
      .select("*")
      .eq("wallet_id", walletId)
      .order("period_end", { ascending: false })
      .limit(100),
    client
      .from("debt_terms")
      .select("*")
      .eq("wallet_id", walletId)
      .order("effective_from", { ascending: false })
      .limit(100),
  ]);
  if (statements.error) throw statements.error;
  if (repayments.error) throw repayments.error;
  if (charges.error) throw charges.error;
  if (terms.error) throw terms.error;

  // A reversal can sit on another page than its original, so look it up by the original IDs.
  const ids = repayments.data.filter((row) => row.kind === "repayment").map((row) => row.id);
  const reversedIds = new Set<string>();
  if (ids.length > 0) {
    const reversals = await client
      .from("debt_repayments")
      .select("reversal_of_id")
      .eq("debt_wallet_id", walletId)
      .in("reversal_of_id", ids);
    if (reversals.error) throw reversals.error;
    for (const row of reversals.data) if (row.reversal_of_id) reversedIds.add(row.reversal_of_id);
  }

  const total = repayments.count ?? repayments.data.length;
  return {
    statements: statements.data,
    repayments: repayments.data,
    reversedIds,
    repaymentPage: {
      page: Math.max(1, repaymentPage),
      pageCount: Math.max(1, Math.ceil(total / REPAYMENT_PAGE_SIZE)),
    },
    charges: charges.data,
    terms: terms.data,
  };
}
