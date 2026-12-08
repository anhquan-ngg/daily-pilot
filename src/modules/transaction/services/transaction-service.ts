import type { SupabaseClient } from "@supabase/supabase-js";
import type { CategoryRow, Database, TransactionRow } from "@/types/database";
import type { CategoryFormValues } from "../schemas/category";
import {
  TRANSACTIONS_PAGE_SIZE,
  type TransactionFilters,
  type TransactionFormValues,
  type TransferFormValues,
} from "../schemas/transaction";

type Client = SupabaseClient<Database>;

export type TransactionListItem = Omit<TransactionRow, "amount" | "signed_amount"> & {
  amount: number;
  signed_amount: number;
  wallet: { name: string } | null;
  category: { name: string; system_key: string | null; color: string | null } | null;
  transfer: {
    id: string;
    from_wallet_id: string;
    to_wallet_id: string;
    amount: number;
    occurred_on: string;
    note: string | null;
  } | null;
};

// Escapes characters that are special in PostgREST filter values and LIKE patterns.
export function escapeSearchTerm(term: string): string {
  return term.replace(/[\\%_,()*"]/g, (char) => `\\${char}`);
}

export async function listTransactions(client: Client, filters: TransactionFilters) {
  let query = client
    .from("transactions")
    .select(
      "*, wallet:wallets!transactions_wallet_id_user_id_fkey(name), category:categories(name, system_key, color), transfer:transfers(id, from_wallet_id, to_wallet_id, amount, occurred_on, note)",
      {
        count: "exact",
      },
    )
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (filters.from) query = query.gte("occurred_on", filters.from);
  if (filters.to) query = query.lte("occurred_on", filters.to);
  if (filters.walletId) query = query.eq("wallet_id", filters.walletId);
  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.type === "transfer") query = query.in("type", ["transfer_in", "transfer_out"]);
  else if (filters.type) query = query.eq("type", filters.type);
  if (filters.minAmount !== undefined) query = query.gte("amount", filters.minAmount);
  if (filters.maxAmount !== undefined) query = query.lte("amount", filters.maxAmount);
  if (filters.q) {
    const term = escapeSearchTerm(filters.q);
    query = query.or(`description.ilike.%${term}%,note.ilike.%${term}%`);
  }

  const fromIndex = (filters.page - 1) * TRANSACTIONS_PAGE_SIZE;
  const { data, count, error } = await query.range(fromIndex, fromIndex + TRANSACTIONS_PAGE_SIZE - 1);
  if (error) throw error;

  const items = (data ?? []).map((row) => {
    const transfer = (row as unknown as { transfer?: { amount: number } | null }).transfer ?? null;
    return {
      ...row,
      amount: Number(row.amount),
      signed_amount: Number(row.signed_amount),
      transfer: transfer ? { ...transfer, amount: Number(transfer.amount) } : null,
    };
  }) as unknown as TransactionListItem[];

  return {
    items,
    total: count ?? 0,
    page: filters.page,
    pageCount: Math.max(1, Math.ceil((count ?? 0) / TRANSACTIONS_PAGE_SIZE)),
  };
}

export async function listCategories(
  client: Client,
  options: { includeArchived?: boolean } = {},
): Promise<CategoryRow[]> {
  let query = client.from("categories").select("*").order("kind").order("name");
  if (!options.includeArchived) query = query.is("archived_at", null);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export function createCategory(client: Client, userId: string, values: CategoryFormValues) {
  return client
    .from("categories")
    .insert({
      user_id: userId,
      kind: values.kind,
      name: values.name,
      color: values.color ?? null,
      system_key: null,
    })
    .select("id")
    .single();
}

export async function updateCategory(client: Client, id: string, values: Omit<CategoryFormValues, "kind">) {
  const { data, error } = await client
    .from("categories")
    .update({
      name: values.name,
      color: values.color ?? null,
    })
    .eq("id", id)
    .is("system_key", null)
    .select("id")
    .maybeSingle();
  if (error) return { error };
  if (!data) return { error: { code: "P0002", message: "Category not found" } };
  return { error: null };
}

export async function archiveCategory(client: Client, id: string, archived: boolean) {
  const { data, error } = await client
    .from("categories")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id)
    .is("system_key", null)
    .select("id")
    .maybeSingle();
  if (error) return { error };
  if (!data) return { error: { code: "P0002", message: "Category not found" } };
  return { error: null };
}

export function createTransaction(client: Client, values: TransactionFormValues) {
  return client.rpc("create_transaction", {
    p_wallet_id: values.walletId,
    p_type: values.type,
    p_amount: values.amount,
    p_occurred_on: values.occurredOn,
    p_category_id: values.categoryId ?? null,
    p_description: values.description ?? null,
    p_note: values.note ?? null,
    p_refund_of_id: values.refundOfId ?? null,
    p_idempotency_key: values.idempotencyKey ?? null,
  });
}

export function updateTransaction(
  client: Client,
  id: string,
  values: Omit<TransactionFormValues, "type" | "refundOfId" | "idempotencyKey">,
) {
  return client.rpc("update_transaction", {
    p_id: id,
    p_wallet_id: values.walletId,
    p_amount: values.amount,
    p_occurred_on: values.occurredOn,
    p_category_id: values.categoryId ?? null,
    p_description: values.description ?? null,
    p_note: values.note ?? null,
  });
}

export function deleteTransaction(client: Client, id: string) {
  return client.rpc("delete_transaction", { p_id: id });
}

export function createTransfer(client: Client, values: TransferFormValues) {
  return client.rpc("create_transfer", {
    p_from_wallet_id: values.fromWalletId,
    p_to_wallet_id: values.toWalletId,
    p_amount: values.amount,
    p_occurred_on: values.occurredOn,
    p_note: values.note ?? null,
    p_idempotency_key: values.idempotencyKey ?? null,
  });
}

export function updateTransfer(client: Client, id: string, values: Omit<TransferFormValues, "idempotencyKey">) {
  return client.rpc("update_transfer", {
    p_id: id,
    p_from_wallet_id: values.fromWalletId,
    p_to_wallet_id: values.toWalletId,
    p_amount: values.amount,
    p_occurred_on: values.occurredOn,
    p_note: values.note ?? null,
  });
}

export function deleteTransfer(client: Client, id: string) {
  return client.rpc("delete_transfer", { p_id: id });
}

/** CSV with formula-injection protection (cells starting with = + - @ are prefixed). */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (value: string | number | null) => {
    if (value === null) return "";
    let text = String(value);
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
