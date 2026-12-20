import { NextResponse, type NextRequest } from "next/server";
import { apiError, NO_STORE, withUser } from "@/lib/api/respond";
import { transactionFilterSchema } from "@/modules/transaction/schemas/transaction";
import { escapeSearchTerm, toCsv } from "@/modules/transaction/services/transaction-service";

const BATCH = 1000;
const MAX_ROWS = 100_000;

export async function GET(request: NextRequest) {
  const raw = Object.fromEntries([...request.nextUrl.searchParams].filter(([, v]) => v !== ""));
  const parsed = transactionFilterSchema.safeParse(raw);
  if (!parsed.success) return apiError(400, "invalid_query", "Invalid filters");
  const f = parsed.data;

  return withUser(async ({ client }) => {
    const rows: (string | number | null)[][] = [
      ["date", "type", "wallet", "category", "amount", "signed_amount", "description", "note", "source"],
    ];
    for (let offset = 0; offset < MAX_ROWS; offset += BATCH) {
      let query = client
        .from("transactions")
        .select(
          "occurred_on, type, amount, signed_amount, description, note, refund_of_id, transfer_id, interest_posting_id, debt_charge_id, debt_repayment_id, wallet:wallets!transactions_wallet_id_user_id_fkey(name), category:categories(name)",
        )
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
      if (f.from) query = query.gte("occurred_on", f.from);
      if (f.to) query = query.lte("occurred_on", f.to);
      if (f.walletId) query = query.eq("wallet_id", f.walletId);
      if (f.categoryId) query = query.eq("category_id", f.categoryId);
      if (f.type === "transfer") query = query.in("type", ["transfer_in", "transfer_out"]);
      else if (f.type) query = query.eq("type", f.type);
      if (f.minAmount !== undefined) query = query.gte("amount", f.minAmount);
      if (f.maxAmount !== undefined) query = query.lte("amount", f.maxAmount);
      if (f.q) {
        const term = escapeSearchTerm(f.q);
        query = query.or(`description.ilike.%${term}%,note.ilike.%${term}%`);
      }
      const { data, error } = await query.range(offset, offset + BATCH - 1);
      if (error) return apiError(500, "internal", "Export failed");
      for (const r of data as unknown as {
        occurred_on: string;
        type: string;
        amount: number;
        signed_amount: number;
        description: string | null;
        note: string | null;
        interest_posting_id: string | null;
        debt_charge_id: string | null;
        debt_repayment_id: string | null;
        transfer_id: string | null;
        refund_of_id: string | null;
        wallet: { name: string } | null;
        category: { name: string } | null;
      }[]) {
        rows.push([
          r.occurred_on,
          r.type,
          r.wallet?.name ?? "",
          r.category?.name ?? "",
          Number(r.amount),
          Number(r.signed_amount),
          r.description,
          r.note,
          r.interest_posting_id
            ? r.type === "expense"
              ? "interest_reversal"
              : "interest_income"
            : r.debt_charge_id
              ? "interest_expense"
              : r.debt_repayment_id
                ? "debt_repayment"
                : r.transfer_id
                  ? "transfer"
                  : r.refund_of_id
                    ? "refund"
                    : "",
        ]);
      }
      if (data.length < BATCH) break;
    }
    // BOM so Excel opens UTF-8 (Vietnamese) correctly.
    return new NextResponse(`\uFEFF${toCsv(rows)}`, {
      headers: {
        ...NO_STORE,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="dailypilot-transactions.csv"',
      },
    });
  });
}
