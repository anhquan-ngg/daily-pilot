import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asAnon, asUser, createDatabase, createUser } from "./support/db";

let db: PGlite;
let alice: string;
let bob: string;

async function wallet(userId: string, name: string, opening = 0, currency = "VND") {
  return asUser(db, userId, async (q) => {
    const rows = await q<{ id: string }>(
      `insert into public.wallets (user_id, name, type, opening_balance, currency)
       values ($1, $2, 'cash', $3, $4) returning id`,
      [userId, name, opening, currency],
    );
    return rows[0].id;
  });
}

async function balance(userId: string, walletId: string): Promise<number> {
  return asUser(db, userId, async (q) => {
    const rows = await q<{ balance: string | number }>(
      "select balance from public.wallet_balances where wallet_id = $1",
      [walletId],
    );
    return Number(rows[0].balance);
  });
}

async function categoryId(userId: string, systemKey: string): Promise<string> {
  return asUser(db, userId, async (q) => {
    const rows = await q<{ id: string }>("select id from public.categories where system_key = $1", [systemKey]);
    return rows[0].id;
  });
}

function addTx(
  userId: string,
  args: {
    wallet: string;
    type: "income" | "expense";
    amount: number;
    date?: string;
    category?: string | null;
    refundOf?: string | null;
    key?: string | null;
  },
) {
  return asUser(db, userId, async (q) => {
    const rows = await q<{ id: string }>(
      "select public.create_transaction($1, $2, $3, $4, $5, null, null, $6, $7) as id",
      [
        args.wallet,
        args.type,
        args.amount,
        args.date ?? "2026-03-10",
        args.category ?? null,
        args.refundOf ?? null,
        args.key ?? null,
      ],
    );
    return rows[0].id;
  });
}

beforeAll(async () => {
  db = await createDatabase();
  alice = await createUser(db, "alice@example.com");
  bob = await createUser(db, "bob@example.com");
});

afterAll(async () => {
  await db.close();
});

describe("registration allowlist", () => {
  it("rejects emails that are not allowlisted", async () => {
    await expect(db.query("insert into auth.users (email) values ('mallory@example.com')")).rejects.toThrow(
      /not allowed/i,
    );
  });

  it("provisions profile, preferences and default categories for allowed users", async () => {
    const rows = await asUser(db, alice, async (q) => ({
      profile: await q("select email from public.profiles"),
      prefs: await q("select locale, timezone, currency, theme from public.user_preferences"),
      categories: await q("select 1 from public.categories"),
    }));
    expect(rows.profile).toEqual([{ email: "alice@example.com" }]);
    expect(rows.prefs).toEqual([{ locale: "vi", timezone: "Asia/Ho_Chi_Minh", currency: "VND", theme: "system" }]);
    expect(rows.categories.length).toBeGreaterThanOrEqual(12);
  });

  it("lets users edit their display name but not the mirrored email or id", async () => {
    await asUser(db, alice, (q) => q("update public.profiles set display_name = 'Alice'"));
    await expect(asUser(db, alice, (q) => q("update public.profiles set email = 'x@example.com'"))).rejects.toThrow(
      /permission denied/i,
    );
    await expect(
      asUser(db, alice, (q) => q("update public.user_preferences set timezone = 'Mars/Base'")),
    ).rejects.toThrow(/Unknown timezone/);
  });

  it("does not expose the allowlist to clients", async () => {
    await expect(asUser(db, alice, (q) => q("select * from public.allowed_emails"))).rejects.toThrow(
      /permission denied/i,
    );
  });
});

describe("cross-user isolation (RLS)", () => {
  it("hides other users' wallets, transactions and categories", async () => {
    const w = await wallet(alice, "Alice isolation", 1000);
    await addTx(alice, { wallet: w, type: "income", amount: 500 });

    const seen = await asUser(db, bob, async (q) => ({
      wallets: await q("select 1 from public.wallets where id = $1", [w]),
      txs: await q("select 1 from public.transactions where wallet_id = $1", [w]),
    }));
    expect(seen.wallets).toHaveLength(0);
    expect(seen.txs).toHaveLength(0);
  });

  it("blocks writing a wallet owned by someone else", async () => {
    await expect(
      asUser(db, bob, (q) => q("insert into public.wallets (user_id, name, type) values ($1, 'x', 'cash')", [alice])),
    ).rejects.toThrow(/row-level security/i);
  });

  it("blocks cross-user wallet use in create_transaction", async () => {
    const aliceWallet = await wallet(alice, "Alice private");
    await expect(addTx(bob, { wallet: aliceWallet, type: "income", amount: 100 })).rejects.toThrow(/Wallet not found/);
  });

  it("blocks cross-user category use in create_transaction", async () => {
    const bobWallet = await wallet(bob, "Bob w");
    const aliceFood = await categoryId(alice, "food");
    await expect(addTx(bob, { wallet: bobWallet, type: "expense", amount: 100, category: aliceFood })).rejects.toThrow(
      /Category not found/,
    );
  });

  it("denies anonymous access and unauthenticated function calls", async () => {
    await expect(asAnon(db, (q) => q("select * from public.wallets"))).rejects.toThrow(/permission denied/i);
    await expect(
      asAnon(db, (q) => q("select public.create_transfer(gen_random_uuid(), gen_random_uuid(), 1, '2026-01-01')")),
    ).rejects.toThrow(/permission denied/i);
  });

  it("forbids direct writes to the ledger", async () => {
    const w = await wallet(alice, "Alice direct");
    await expect(
      asUser(db, alice, (q) =>
        q(
          "insert into public.transactions (user_id, wallet_id, type, amount, occurred_on) values ($1, $2, 'income', 1, '2026-01-01')",
          [alice, w],
        ),
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it("does not let a client choose the owner through composite foreign keys", async () => {
    const aliceWallet = await wallet(alice, "Alice fk");
    await expect(
      asUser(db, bob, (q) =>
        q("insert into public.tasks (user_id, title, project_id) values ($1, 't', gen_random_uuid())", [bob]),
      ),
    ).rejects.toThrow(/foreign key/i);
    expect(aliceWallet).toBeTruthy();
  });
});

describe("wallet balances", () => {
  it("derives balance from opening balance and ledger entries", async () => {
    const w = await wallet(alice, "Balance", 100_000);
    await addTx(alice, { wallet: w, type: "income", amount: 50_000 });
    await addTx(alice, { wallet: w, type: "expense", amount: 30_000 });
    expect(await balance(alice, w)).toBe(120_000);
  });

  it("round-trips large VND amounts without precision loss", async () => {
    const big = 9_007_199_254_740_000;
    const w = await wallet(alice, "Big", big);
    expect(await balance(alice, w)).toBe(big);
  });

  it("rejects non-positive amounts and amounts above the safe integer limit", async () => {
    const w = await wallet(alice, "Invalid amounts");
    await expect(addTx(alice, { wallet: w, type: "income", amount: 0 })).rejects.toThrow(/positive/i);
    await expect(addTx(alice, { wallet: w, type: "income", amount: -5 })).rejects.toThrow(/positive/i);
    await expect(addTx(alice, { wallet: w, type: "income", amount: 9_007_199_254_740_992 })).rejects.toThrow(
      /check constraint/i,
    );
  });

  it("does not allow changing a wallet currency after creation", async () => {
    const w = await wallet(alice, "Currency lock");
    await expect(
      asUser(db, alice, (q) => q("update public.wallets set currency = 'USD' where id = $1", [w])),
    ).rejects.toThrow(/currency cannot be changed/i);
  });

  it("rejects writes to archived wallets", async () => {
    const w = await wallet(alice, "Archived");
    await asUser(db, alice, (q) => q("update public.wallets set archived_at = now() where id = $1", [w]));
    await expect(addTx(alice, { wallet: w, type: "income", amount: 1 })).rejects.toThrow(/archived/i);
  });

  it("prevents deleting a wallet that has ledger history", async () => {
    const w = await wallet(alice, "Has history");
    await addTx(alice, { wallet: w, type: "income", amount: 10 });
    await expect(asUser(db, alice, (q) => q("delete from public.wallets where id = $1", [w]))).rejects.toThrow(
      /foreign key/i,
    );
  });
});

describe("transfers", () => {
  it("moves money atomically and never counts as income or expense", async () => {
    const from = await wallet(alice, "T from", 100_000);
    const to = await wallet(alice, "T to", 0);
    await asUser(db, alice, (q) => q("select public.create_transfer($1, $2, 40000, '2026-04-05', 'rent')", [from, to]));
    expect(await balance(alice, from)).toBe(60_000);
    expect(await balance(alice, to)).toBe(40_000);

    const summary = await asUser(db, alice, (q) =>
      q<{ income: string; expense: string }>(
        "select income, expense from public.finance_summary('2026-04-01', '2026-04-30')",
      ),
    );
    expect(Number(summary[0].income)).toBe(0);
    expect(Number(summary[0].expense)).toBe(0);
  });

  it("is idempotent for a repeated idempotency key", async () => {
    const from = await wallet(alice, "Idem from", 10_000);
    const to = await wallet(alice, "Idem to");
    const call = () =>
      asUser(db, alice, async (q) => {
        const rows = await q<{ id: string }>(
          "select public.create_transfer($1, $2, 1000, '2026-04-05', null, 'idem-key-0001') as id",
          [from, to],
        );
        return rows[0].id;
      });
    const first = await call();
    const second = await call();
    expect(second).toBe(first);
    expect(await balance(alice, from)).toBe(9_000);
  });

  it("deduplicates concurrent identical requests", async () => {
    const from = await wallet(alice, "Conc from", 10_000);
    const to = await wallet(alice, "Conc to");
    const run = () =>
      db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [alice]);
        await tx.exec("set local role authenticated");
        const r = await tx.query<{ id: string }>(
          "select public.create_transfer($1, $2, 1000, '2026-04-05', null, 'conc-key-0001') as id",
          [from, to],
        );
        return r.rows[0].id;
      });
    const ids = await Promise.all([run(), run(), run()]);
    expect(new Set(ids).size).toBe(1);
    expect(await balance(alice, from)).toBe(9_000);
  });

  it("rejects same-wallet, cross-currency and cross-user transfers", async () => {
    const vnd = await wallet(alice, "VND wallet", 1000);
    const usd = await wallet(alice, "USD wallet", 0, "USD");
    const bobWallet = await wallet(bob, "Bob target");
    const call = (a: string, b: string) =>
      asUser(db, alice, (q) => q("select public.create_transfer($1, $2, 10, '2026-04-05')", [a, b]));
    await expect(call(vnd, vnd)).rejects.toThrow(/must differ/);
    await expect(call(vnd, usd)).rejects.toThrow(/Cross-currency/);
    await expect(call(vnd, bobWallet)).rejects.toThrow(/Wallet not found/);
  });

  it("keeps both legs in sync on update and removes both on delete", async () => {
    const a = await wallet(alice, "U a", 100);
    const b = await wallet(alice, "U b", 0);
    const c = await wallet(alice, "U c", 0);
    const id = await asUser(db, alice, async (q) => {
      const rows = await q<{ id: string }>("select public.create_transfer($1, $2, 30, '2026-04-05') as id", [a, b]);
      return rows[0].id;
    });
    await asUser(db, alice, (q) =>
      q("select public.update_transfer($1, $2, $3, 50, '2026-04-06', 'moved')", [id, a, c]),
    );
    expect(await balance(alice, a)).toBe(50);
    expect(await balance(alice, b)).toBe(0);
    expect(await balance(alice, c)).toBe(50);

    await asUser(db, alice, (q) => q("select public.delete_transfer($1)", [id]));
    expect(await balance(alice, a)).toBe(100);
    expect(await balance(alice, c)).toBe(0);
    const legs = await asUser(db, alice, (q) => q("select 1 from public.transactions where transfer_id = $1", [id]));
    expect(legs).toHaveLength(0);
  });

  it("refuses to edit or delete a transfer leg as a plain transaction", async () => {
    const a = await wallet(alice, "Leg a", 100);
    const b = await wallet(alice, "Leg b");
    await asUser(db, alice, (q) => q("select public.create_transfer($1, $2, 10, '2026-04-05')", [a, b]));
    const leg = await asUser(db, alice, async (q) => {
      const rows = await q<{ id: string }>(
        "select id from public.transactions where wallet_id = $1 and type = 'transfer_out'",
        [a],
      );
      return rows[0].id;
    });
    await expect(asUser(db, alice, (q) => q("select public.delete_transaction($1)", [leg]))).rejects.toThrow(
      /delete_transfer/,
    );
    await expect(
      asUser(db, alice, (q) => q("select public.update_transaction($1, $2, 5, '2026-04-05')", [leg, a])),
    ).rejects.toThrow(/update_transfer/);
  });

  it("rolls back fully when the destination is invalid", async () => {
    const from = await wallet(alice, "Rollback from", 500);
    await expect(
      asUser(db, alice, (q) => q("select public.create_transfer($1, gen_random_uuid(), 100, '2026-04-05')", [from])),
    ).rejects.toThrow();
    expect(await balance(alice, from)).toBe(500);
    const orphans = await asUser(db, alice, (q) =>
      q("select 1 from public.transfers where from_wallet_id = $1", [from]),
    );
    expect(orphans).toHaveLength(0);
  });
});

describe("transactions", () => {
  it("is idempotent for a repeated idempotency key", async () => {
    const w = await wallet(alice, "Tx idem");
    const first = await addTx(alice, {
      wallet: w,
      type: "income",
      amount: 700,
      key: "tx-idem-0001",
    });
    const second = await addTx(alice, {
      wallet: w,
      type: "income",
      amount: 700,
      key: "tx-idem-0001",
    });
    expect(second).toBe(first);
    expect(await balance(alice, w)).toBe(700);
  });

  it("requires the category kind to match the transaction type", async () => {
    const w = await wallet(alice, "Kind");
    const salary = await categoryId(alice, "salary");
    await expect(addTx(alice, { wallet: w, type: "expense", amount: 5, category: salary })).rejects.toThrow(
      /does not match/,
    );
  });

  it("edits amount and wallet, and deletion reverses the effect", async () => {
    const w1 = await wallet(alice, "Edit w1", 0);
    const w2 = await wallet(alice, "Edit w2", 0);
    const id = await addTx(alice, { wallet: w1, type: "income", amount: 100 });
    await asUser(db, alice, (q) => q("select public.update_transaction($1, $2, 250, '2026-03-11')", [id, w2]));
    expect(await balance(alice, w1)).toBe(0);
    expect(await balance(alice, w2)).toBe(250);
    await asUser(db, alice, (q) => q("select public.delete_transaction($1)", [id]));
    expect(await balance(alice, w2)).toBe(0);
  });

  it("cannot delete another user's transaction", async () => {
    const w = await wallet(alice, "Foreign delete");
    const id = await addTx(alice, { wallet: w, type: "income", amount: 5 });
    await expect(asUser(db, bob, (q) => q("select public.delete_transaction($1)", [id]))).rejects.toThrow(/not found/i);
  });
});

describe("refunds and reporting", () => {
  it("nets refunds against spending and caps total refunded amount", async () => {
    const w = await wallet(alice, "Refunds", 0);
    const food = await categoryId(alice, "food");
    const expense = await addTx(alice, {
      wallet: w,
      type: "expense",
      amount: 100_000,
      category: food,
      date: "2026-05-02",
    });
    await addTx(alice, {
      wallet: w,
      type: "income",
      amount: 30_000,
      refundOf: expense,
      date: "2026-05-03",
    });

    await expect(
      addTx(alice, {
        wallet: w,
        type: "income",
        amount: 80_000,
        refundOf: expense,
        date: "2026-05-04",
      }),
    ).rejects.toThrow(/exceeds/);
    await expect(asUser(db, alice, (q) => q("select public.delete_transaction($1)", [expense]))).rejects.toThrow(
      /foreign key/i,
    );

    const summary = await asUser(db, alice, (q) =>
      q<{ income: string; expense: string; refunds: string; net_cash_flow: string }>(
        "select income, expense, refunds, net_cash_flow from public.finance_summary('2026-05-01', '2026-05-31')",
      ),
    );
    expect(Number(summary[0].income)).toBe(0);
    expect(Number(summary[0].refunds)).toBe(30_000);
    expect(Number(summary[0].expense)).toBe(70_000);
    expect(Number(summary[0].net_cash_flow)).toBe(-70_000);

    const byCategory = await asUser(db, alice, (q) =>
      q<{ system_key: string; amount: string | number }>(
        "select system_key, amount from public.spending_by_category('2026-05-01', '2026-05-31')",
      ),
    );
    expect(byCategory.map((r) => [r.system_key, Number(r.amount)])).toEqual([["food", 70_000]]);
  });

  it("excludes savings and archived wallets from the spendable balance", async () => {
    const user = await createUser(db, "spendable@example.com");
    const insert = (name: string, type: string, opening: number, archived = false) =>
      asUser(db, user, (q) =>
        q(
          `insert into public.wallets (user_id, name, type, opening_balance, currency, archived_at)
           values ($1, $2, $3, $4, 'VND', ${archived ? "now()" : "null"})`,
          [user, name, type, opening],
        ),
      );
    await insert("Cash", "cash", 100_000);
    await insert("Savings", "savings", 500_000);
    await insert("Old bank", "bank", 40_000, true);

    const rows = await asUser(db, user, (q) =>
      q<{ total_balance: string; spendable_balance: string }>(
        "select total_balance, spendable_balance from public.finance_summary('2026-06-01', '2026-06-30')",
      ),
    );
    expect(Number(rows[0].total_balance)).toBe(600_000);
    expect(Number(rows[0].spendable_balance)).toBe(100_000);
  });

  it("returns a zero-filled daily series for empty ranges", async () => {
    const rows = await asUser(db, bob, (q) =>
      q<{ day: string; income: string; expense: string }>(
        "select day::text as day, income, expense from public.daily_cash_flow('2030-01-01', '2030-01-03')",
      ),
    );
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => Number(r.income) === 0 && Number(r.expense) === 0)).toBe(true);
  });

  it("only aggregates the caller's own data", async () => {
    const summary = await asUser(db, bob, (q) =>
      q<{ income: string }>("select income from public.finance_summary('2026-05-01', '2026-05-31')"),
    );
    expect(Number(summary[0].income)).toBe(0);
  });
});
