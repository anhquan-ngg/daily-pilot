import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, InterestPostingRow, InterestTermsRow } from "@/types/database";
import type { InterestTermsValues } from "../schemas/interest";

type Client = SupabaseClient<Database>;

const POSTING_HISTORY_LIMIT = 500;
const REVERSAL_LOOKUP_CHUNK = 100;

export async function setInterestTerms(client: Client, values: InterestTermsValues) {
  return client.rpc("set_interest_terms", {
    p_wallet_id: values.walletId,
    p_effective_from: values.effectiveFrom,
    p_enabled: values.enabled,
    p_rate: values.rate,
    p_rate_period: values.ratePeriod,
    p_balance_method: values.balanceMethod,
    p_posting_frequency: values.postingFrequency,
  });
}

/** `true` only when the call succeeded and no interest period is still waiting to be posted. */
export async function catchUpInterest(client: Client): Promise<boolean> {
  try {
    const { data, error } = await client.rpc("catch_up_interest");
    return !error && data[0]?.pending === false;
  } catch {
    return false;
  }
}

function normalizeTerms(row: InterestTermsRow): InterestTermsRow {
  return { ...row, rate: Number(row.rate) };
}

function normalizePosting(row: InterestPostingRow): InterestPostingRow {
  return { ...row, amount: Number(row.amount) };
}

export async function listInterestTerms(client: Client, walletIds: readonly string[]) {
  if (walletIds.length === 0) return new Map<string, InterestTermsRow[]>();
  const { data, error } = await client
    .from("interest_terms")
    .select("*")
    .in("wallet_id", [...walletIds])
    .order("effective_from", { ascending: false });
  if (error) throw error;
  const byWallet = new Map<string, InterestTermsRow[]>();
  for (const row of data) {
    const list = byWallet.get(row.wallet_id) ?? [];
    list.push(normalizeTerms(row));
    byWallet.set(row.wallet_id, list);
  }
  return byWallet;
}

export async function listInterestPostings(client: Client, walletIds: readonly string[]) {
  if (walletIds.length === 0) return new Map<string, InterestPostingRow[]>();
  const { data, error } = await client
    .from("interest_postings")
    .select("*")
    .in("wallet_id", [...walletIds])
    .order("period_end", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(POSTING_HISTORY_LIMIT);
  if (error) throw error;

  // A reversal shares its original's period, so the window can cut between the two rows. Load the missing
  // reversals by original ID so "reversed" never depends on where the window ends.
  const loaded = new Set(data.map((row) => row.id));
  const originals = data.filter((row) => row.reversal_of_id === null).map((row) => row.id);
  const reversals: InterestPostingRow[] = [];
  for (let i = 0; i < originals.length; i += REVERSAL_LOOKUP_CHUNK) {
    const { data: found, error: reversalError } = await client
      .from("interest_postings")
      .select("*")
      .in("reversal_of_id", originals.slice(i, i + REVERSAL_LOOKUP_CHUNK));
    if (reversalError) throw reversalError;
    reversals.push(...found.filter((row) => !loaded.has(row.id)));
  }

  const byWallet = new Map<string, InterestPostingRow[]>();
  for (const row of [...data, ...reversals]) {
    const list = byWallet.get(row.wallet_id) ?? [];
    list.push(normalizePosting(row));
    byWallet.set(row.wallet_id, list);
  }
  return byWallet;
}
/** `null` means the preview is not available yet (period-end balance before the month ends). */
export async function previewInterest(client: Client, walletId: string): Promise<number | null> {
  const { data, error } = await client.rpc("preview_interest", { p_wallet_id: walletId });
  if (error) throw error;
  return data === null ? null : Number(data);
}
