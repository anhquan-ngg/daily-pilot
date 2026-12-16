import { NextResponse } from "next/server";
import { apiError, NO_STORE, withUser } from "@/lib/api/respond";

const TABLES = [
  "profiles",
  "user_preferences",
  "wallets",
  "categories",
  "transfers",
  "transactions",
  "interest_terms",
  "interest_postings",
  "debt_accounts",
  "debt_terms",
  "debt_statements",
  "debt_interest_charges",
  "debt_repayments",
  "projects",
  "tasks",
  "calendar_events",
  "time_entries",
] as const;

const PAGE = 1000;

export async function GET() {
  return withUser(async ({ client }) => {
    const data: Record<string, unknown[]> = {};
    for (const table of TABLES) {
      const rows: unknown[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const { data: page, error } = await client
          .from(table)
          .select("*")
          .range(offset, offset + PAGE - 1);
        if (error) return apiError(500, "internal", "Export failed");
        rows.push(...page);
        if (page.length < PAGE) break;
      }
      data[table] = rows;
    }
    return new NextResponse(JSON.stringify({ exportedAt: new Date().toISOString(), version: 1, data }, null, 2), {
      headers: {
        ...NO_STORE,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="dailypilot-export.json"',
      },
    });
  });
}
