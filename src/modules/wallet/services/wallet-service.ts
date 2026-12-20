import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, WalletRow } from "@/types/database";
import type { WalletFormValues, WalletUpdateValues } from "../schemas/wallet";

type Client = SupabaseClient<Database>;

export type WalletWithBalance = WalletRow & { balance: number };

export async function listWallets(
  client: Client,
  options: { includeArchived?: boolean; type?: WalletRow["type"] } = {},
) {
  let query = client.from("wallets").select("*").order("created_at", { ascending: true });
  if (!options.includeArchived) query = query.is("archived_at", null);
  if (options.type) query = query.eq("type", options.type);
  const { data: wallets, error } = await query;
  if (error) throw error;

  const { data: balances, error: balanceError } = await client.from("wallet_balances").select("wallet_id, balance");
  if (balanceError) throw balanceError;

  const byId = new Map(balances.map((row) => [row.wallet_id, Number(row.balance)]));
  return wallets.map((wallet): WalletWithBalance => ({
    ...wallet,
    opening_balance: Number(wallet.opening_balance),
    balance: byId.get(wallet.id) ?? Number(wallet.opening_balance),
  }));
}

export async function getWallet(client: Client, id: string) {
  const { data, error } = await client.from("wallets").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createWallet(client: Client, userId: string, values: WalletFormValues) {
  return client
    .from("wallets")
    .insert({
      user_id: userId,
      name: values.name,
      type: values.type,
      opening_balance: values.openingBalance,
      color: values.color ?? null,
      description: values.description ?? null,
    })
    .select("id")
    .single();
}

export async function updateWallet(
  client: Client,
  id: string,
  values: Pick<WalletUpdateValues, "name" | "type" | "color" | "description">,
) {
  return client
    .from("wallets")
    .update({
      name: values.name,
      type: values.type,
      color: values.color ?? null,
      description: values.description ?? null,
    })
    .eq("id", id)
    .select("id")
    .single();
}

export async function setWalletArchived(client: Client, id: string, archived: boolean) {
  return client
    .from("wallets")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id")
    .single();
}
