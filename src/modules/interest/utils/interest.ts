import type { InterestPostingRow, InterestTermsRow, WalletRow } from "@/types/database";

export const INTEREST_WALLET_TYPES: readonly WalletRow["type"][] = ["bank", "e_wallet", "savings"];

export function isInterestEligible(wallet: Pick<WalletRow, "type" | "currency">): boolean {
  return INTEREST_WALLET_TYPES.includes(wallet.type) && wallet.currency === "VND";
}

/** Terms in force on `today`; falls back to the earliest future version so a scheduled start is still visible. */
export function currentTerms(terms: readonly InterestTermsRow[], today: string): InterestTermsRow | null {
  const sorted = [...terms].sort((a, b) => b.effective_from.localeCompare(a.effective_from));
  return sorted.find((row) => row.effective_from <= today) ?? sorted.at(-1) ?? null;
}

export type PostingEntry = {
  posting: InterestPostingRow;
  kind: "posting" | "reversal";
  reversed: boolean;
};

/** Newest period first. A posting is "reversed" when another row points at it; reversal rows keep the original amount. */
export function buildPostingHistory(postings: readonly InterestPostingRow[]): PostingEntry[] {
  const reversedIds = new Set(postings.flatMap((row) => (row.reversal_of_id ? [row.reversal_of_id] : [])));
  return [...postings]
    .sort(
      (a, b) =>
        b.period_end.localeCompare(a.period_end) ||
        Number(a.reversal_of_id !== null) - Number(b.reversal_of_id !== null) ||
        b.created_at.localeCompare(a.created_at),
    )
    .map((posting) => ({
      posting,
      kind: posting.reversal_of_id ? "reversal" : "posting",
      reversed: reversedIds.has(posting.id),
    }));
}

export function formatRate(rate: number): string {
  return String(Number(rate.toFixed(6)));
}
