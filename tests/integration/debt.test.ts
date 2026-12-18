import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createDatabase, createUser } from "./support/db";

let db: PGlite;
let counter = 0;

const DAY = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (isoDate: string, n: number) => iso(toMs(isoDate) + n * DAY);
const monthEnd = (isoDate: string) => {
  const d = new Date(toMs(isoDate));
  return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
};
const monthStart = (isoDate: string, offset: number) => {
  const d = new Date(toMs(isoDate));
  return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
};
const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);

async function newUser() {
  counter += 1;
  return createUser(db, `debt${counter}@example.com`);
}

async function todayOf(user: string): Promise<string> {
  const rows = (await db.query<{ d: string }>("select finance_private.today($1)::text as d", [user])).rows;
  return rows[0].d;
}

type Terms = {
  opening?: number;
  opened: string;
  statementDay?: number;
  dueDay?: number;
  grace?: boolean;
  rate?: number;
  ratePeriod?: string;
  compounding?: string;
  frequency?: string;
  type?: string;
};

async function createDebt(user: string, t: Terms): Promise<string> {
  const rows = await asUser(db, user, (q) =>
    q<{ id: string }>("select public.create_debt_account($1,$2,$3,null,null,$4,$5,$6,$7,$8,$9,$10,$11) as id", [
      `Card ${(counter += 1)}`,
      t.type ?? "credit_card",
      t.opening ?? 0,
      t.opened,
      t.statementDay ?? 31,
      t.dueDay ?? 15,
      t.grace ?? false,
      t.rate ?? 24,
      t.ratePeriod ?? "annual",
      t.compounding ?? "simple",
      t.frequency ?? "monthly",
    ]),
  );
  return rows[0].id;
}

async function cash(user: string, opening = 0, type = "bank"): Promise<string> {
  const rows = await asUser(db, user, (q) =>
    q<{ id: string }>(
      "insert into public.wallets (user_id, name, type, opening_balance) values ($1,$2,$3,$4) returning id",
      [user, `W${(counter += 1)}`, type, opening],
    ),
  );
  return rows[0].id;
}

async function catchUp(user: string, wallet: string) {
  const today = await todayOf(user);
  await db.query("select finance_private.catch_up_debt_wallet($1,$2,$3::date)", [user, wallet, today]);
}

async function charges(wallet: string) {
  return (
    await db.query<{ status: string; amount: string; period_start: string; period_end: string; posted_on: string }>(
      `select status, amount::text, period_start::text, period_end::text, posted_on::text
       from public.debt_interest_charges where wallet_id = $1 order by period_start`,
      [wallet],
    )
  ).rows;
}

async function balance(wallet: string): Promise<number> {
  const rows = (
    await db.query<{ balance: string }>("select balance::text from public.wallet_balances where wallet_id = $1", [
      wallet,
    ])
  ).rows;
  return Number(rows[0].balance);
}

function expectedMonthly(o: { opening: number; ratePct: number; compound: boolean; opened: string; today: string }) {
  const out: { amount: number; start: string; end: string }[] = [];
  let start = o.opened;
  let carry = BigInt(0);
  let interest = BigInt(0);
  for (;;) {
    const end = monthEnd(start);
    if (end >= o.today) break;
    const days = BigInt(daysBetween(start, end) + 1);
    const base = BigInt(o.opening) + (o.compound ? interest : BigInt(0));
    const num = base * BigInt(o.ratePct) * days;
    const amount = (num + carry + BigInt(18250)) / BigInt(36500);
    carry = num + carry - amount * BigInt(36500);
    interest += amount;
    out.push({ amount: Number(amount), start, end });
    start = addDays(end, 1);
  }
  return out;
}

beforeAll(async () => {
  db = await createDatabase();
});

afterAll(async () => {
  await db.close();
});

describe("calendar clamping", () => {
  it("clamps day 31 and 30 to the month length", async () => {
    const q = async (from: string, day: number) =>
      (await db.query<{ d: string }>("select finance_private.debt_month_date($1::date,$2)::text as d", [from, day]))
        .rows[0].d;
    expect(await q("2027-02-01", 31)).toBe("2027-02-28");
    expect(await q("2028-02-01", 31)).toBe("2028-02-29");
    expect(await q("2027-04-01", 31)).toBe("2027-04-30");
    expect(await q("2027-04-30", 31)).toBe("2027-04-30");
    expect(await q("2027-04-30", 15)).toBe("2027-05-15");
    expect(await q("2027-01-31", 30)).toBe("2027-02-28");
  });
});

describe("managed debt wallets", () => {
  it("creates a protected liability wallet with opening debt", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const wallet = await createDebt(user, { opening: 5_000_000, opened: today });
    expect(await balance(wallet)).toBe(-5_000_000);
    const overview = await asUser(db, user, (q) =>
      q<{ outstanding: string; principal: string; status: string }>("select * from public.debt_overview()"),
    );
    expect(overview).toHaveLength(1);
    expect(Number(overview[0].outstanding)).toBe(5_000_000);
    expect(Number(overview[0].principal)).toBe(5_000_000);
    expect(overview[0].status).toBe("active");
    await expect(
      asUser(db, user, (q) => q("update public.wallets set type = 'bank' where id = $1", [wallet])),
    ).rejects.toThrow(/cannot be changed/i);
    await expect(
      asUser(db, user, (q) => q("update public.wallets set opening_balance = 0 where id = $1", [wallet])),
    ).rejects.toThrow(/cannot be changed/i);
  });

  it("allows only same-day purchases and refunds, never edits, deletes, transfers or income", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const wallet = await createDebt(user, { opened: today });
    const other = await cash(user, 1_000_000);
    const expense = await asUser(db, user, (q) =>
      q<{ id: string }>("select public.create_transaction($1,'expense',100000,$2) as id", [wallet, today]),
    );
    expect(await balance(wallet)).toBe(-100_000);
    await expect(
      asUser(db, user, (q) =>
        q("select public.create_transaction($1,'expense',1000,$2)", [wallet, addDays(today, -1)]),
      ),
    ).rejects.toThrow(/dated today/);
    await expect(
      asUser(db, user, (q) => q("select public.create_transaction($1,'income',1000,$2)", [wallet, today])),
    ).rejects.toThrow(/only purchases/);
    await expect(
      asUser(db, user, (q) => q("select public.create_transfer($1,$2,1000,$3)", [other, wallet, today])),
    ).rejects.toThrow(/only purchases/);
    await expect(
      asUser(db, user, (q) => q("select public.create_transfer($1,$2,1000,$3)", [wallet, other, today])),
    ).rejects.toThrow(/only purchases/);
    await expect(
      asUser(db, user, (q) => q("select public.update_transaction($1,$2,5,$3)", [expense[0].id, wallet, today])),
    ).rejects.toThrow(/cannot be changed/);
    await expect(asUser(db, user, (q) => q("select public.delete_transaction($1)", [expense[0].id]))).rejects.toThrow(
      /cannot be changed/,
    );
    await expect(
      asUser(db, user, (q) =>
        q("select public.create_transaction($1,'income',40000,$2,null,null,null,$3)", [other, today, expense[0].id]),
      ),
    ).rejects.toThrow(/original wallet/i);
    await asUser(db, user, (q) =>
      q("select public.create_transaction($1,'income',40000,$2,null,null,null,$3)", [wallet, today, expense[0].id]),
    );
    expect(await balance(wallet)).toBe(-60_000);
  });

  it("moving a funding expense into a debt wallet is subject to the same date rule", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const wallet = await createDebt(user, { opened: today });
    const other = await cash(user, 1_000_000);
    const old = await asUser(db, user, (q) =>
      q<{ id: string }>("select public.create_transaction($1,'expense',1000,$2) as id", [other, addDays(today, -3)]),
    );
    await expect(
      asUser(db, user, (q) =>
        q("select public.update_transaction($1,$2,1000,$3)", [old[0].id, wallet, addDays(today, -3)]),
      ),
    ).rejects.toThrow(/dated today/);
  });

  it("keeps legacy credit-card wallets untouched", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const legacy = await cash(user, 0, "credit_card");
    const other = await cash(user, 1_000_000);
    await asUser(db, user, (q) =>
      q("select public.create_transfer($1,$2,1000,$3)", [other, legacy, addDays(today, -5)]),
    );
    await asUser(db, user, (q) => q("update public.wallets set type = 'bank' where id = $1", [legacy]));
    expect(await balance(legacy)).toBe(1000);
  });

  it("rejects archiving while debt remains and allows it once settled", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const wallet = await createDebt(user, { opened: today, rate: 0 });
    const source = await cash(user, 1_000_000);
    await asUser(db, user, (q) => q("select public.create_transaction($1,'expense',100000,$2)", [wallet, today]));
    await expect(
      asUser(db, user, (q) => q("update public.wallets set archived_at = now() where id = $1", [wallet])),
    ).rejects.toThrow(/cannot be archived/);
    await asUser(db, user, (q) =>
      q("select public.create_debt_repayment($1,$2,100000,100000,0,$3)", [source, wallet, today]),
    );
    await asUser(db, user, (q) => q("update public.wallets set archived_at = now() where id = $1", [wallet]));
  });

  it("isolates debts between users", async () => {
    const alice = await newUser();
    const bob = await newUser();
    const today = await todayOf(alice);
    const wallet = await createDebt(alice, { opened: today });
    expect(await asUser(db, bob, (q) => q("select * from public.debt_accounts"))).toHaveLength(0);
    expect(await asUser(db, bob, (q) => q("select * from public.debt_overview()"))).toHaveLength(0);
    await expect(asUser(db, bob, (q) => q("select * from public.debt_statements($1)", [wallet]))).rejects.toThrow(
      /not found/i,
    );
    await expect(
      asUser(db, bob, (q) =>
        q(
          "insert into public.debt_accounts (user_id, wallet_id, opened_on, statement_day, due_day, grace_if_paid_in_full) values ($1,$2,now(),1,2,false)",
          [bob, wallet],
        ),
      ),
    ).rejects.toThrow();
  });

  it("validates creation input", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    await expect(createDebt(user, { opened: today, type: "bank" })).rejects.toThrow(/credit card or pay later/);
    await expect(createDebt(user, { opened: addDays(today, 1) })).rejects.toThrow(/start date/);
    await expect(createDebt(user, { opened: today, grace: true, frequency: "daily" })).rejects.toThrow(/Grace/);
    await expect(createDebt(user, { opened: today, statementDay: 32 })).rejects.toThrow(/statement or due day/);
    await createDebt(user, { opened: today, type: "pay_later" });
  });
});

describe("interest charging", () => {
  it("charges simple monthly interest per statement cycle with shared rounding", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = monthStart(today, -3);
    const wallet = await createDebt(user, { opening: 20_000_000, opened });
    await catchUp(user, wallet);
    const rows = await charges(wallet);
    const expected = expectedMonthly({ opening: 20_000_000, ratePct: 24, compound: false, opened, today });
    expect(rows.map((r) => Number(r.amount))).toEqual(expected.map((e) => e.amount));
    expect(rows.map((r) => r.posted_on)).toEqual(expected.map((e) => addDays(e.end, 1)));
    expect(await balance(wallet)).toBe(-(20_000_000 + expected.reduce((s, e) => s + e.amount, 0)));
    const stmts = await db.query("select * from public.debt_statements where wallet_id = $1", [wallet]);
    expect(stmts.rows).toHaveLength(expected.length);
    await catchUp(user, wallet);
    expect(await charges(wallet)).toHaveLength(expected.length);
    expect(
      (
        await db.query("select * from public.transactions where debt_charge_id is not null and wallet_id = $1", [
          wallet,
        ])
      ).rows,
    ).toHaveLength(expected.length);
  });

  it("compounds only explicitly charged interest", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = monthStart(today, -3);
    const wallet = await createDebt(user, { opening: 20_000_000, opened, compounding: "compound" });
    await catchUp(user, wallet);
    const expected = expectedMonthly({ opening: 20_000_000, ratePct: 24, compound: true, opened, today });
    expect((await charges(wallet)).map((r) => Number(r.amount))).toEqual(expected.map((e) => e.amount));
    const simple = expectedMonthly({ opening: 20_000_000, ratePct: 24, compound: false, opened, today });
    expect(expected[1].amount).toBeGreaterThan(simple[1].amount);
  });

  it("converts a monthly rate to nominal annual by x12", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = monthStart(today, -2);
    const monthly = await createDebt(user, { opening: 10_000_000, opened, rate: 2, ratePeriod: "monthly" });
    const annual = await createDebt(user, { opening: 10_000_000, opened, rate: 24, ratePeriod: "annual" });
    await catchUp(user, monthly);
    await catchUp(user, annual);
    expect((await charges(monthly)).map((r) => r.amount)).toEqual((await charges(annual)).map((r) => r.amount));
  });

  it("charges and compounds daily with a carried remainder", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = addDays(today, -5);
    // The statement day falls on exactly one date inside the five days, so exactly one statement is created.
    const statementDate = addDays(today, -3);
    const wallet = await createDebt(user, {
      opening: 10_000_000,
      opened,
      statementDay: new Date(toMs(statementDate)).getUTCDate(),
      rate: 6,
      frequency: "daily",
      compounding: "compound",
    });
    await catchUp(user, wallet);
    const rows = await charges(wallet);
    expect(rows).toHaveLength(5);
    let carry = BigInt(0);
    let interest = BigInt(0);
    const expected: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const num = (BigInt(10_000_000) + interest) * BigInt(6);
      const amount = (num + carry + BigInt(18250)) / BigInt(36500);
      carry = num + carry - amount * BigInt(36500);
      interest += amount;
      expected.push(Number(amount));
    }
    expect(rows.map((r) => Number(r.amount))).toEqual(expected);
    expect(expected[0]).toBe(1644);
    expect(rows[0].posted_on).toBe(addDays(opened, 1));
    const statements = (
      await db.query<{ cycle_start: string; statement_date: string; statement_balance: string }>(
        "select cycle_start::text, statement_date::text, statement_balance::text from public.debt_statements where wallet_id = $1 order by statement_date",
        [wallet],
      )
    ).rows;
    expect(statements.map((s) => [s.cycle_start, s.statement_date])).toEqual([[opened, statementDate]]);
    // Charges posted on or before the statement date: the first two daily periods.
    expect(Number(statements[0].statement_balance)).toBe(10_000_000 + expected[0] + expected[1]);
  });

  it("waives interest when a statement is paid in full by its due date (grace)", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = monthStart(today, -3);
    const wallet = await createDebt(user, { opening: 20_000_000, opened, grace: true, dueDay: 15 });
    const source = await cash(user, 50_000_000);
    const statementDate = monthEnd(opened);
    const repayDate = addDays(statementDate, 1);
    const [header] = (
      await db.query<{ id: string }>(
        `insert into public.debt_repayments (user_id, kind, source_wallet_id, debt_wallet_id, amount, principal_amount, interest_amount, occurred_on)
         values ($1,'repayment',$2,$3,20000000,20000000,0,$4) returning id`,
        [user, source, wallet, repayDate],
      )
    ).rows;
    await db.query(
      `insert into public.transactions (user_id, wallet_id, type, amount, occurred_on, debt_repayment_id)
       values ($1,$2,'transfer_out',20000000,$4,$5), ($1,$3,'transfer_in',20000000,$4,$5)`,
      [user, source, wallet, repayDate, header.id],
    );
    await catchUp(user, wallet);
    const rows = await charges(wallet);
    expect(rows[0].status).toBe("waived");
    expect(rows[0].amount).toBe("0");
    expect(rows.every((r) => r.status !== "charged")).toBe(true);
    expect(await balance(wallet)).toBe(0);
  });

  it("charges the cycle on the day after the due date when grace is missed", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = monthStart(today, -3);
    const wallet = await createDebt(user, { opening: 20_000_000, opened, grace: true, dueDay: 15 });
    const source = await cash(user, 50_000_000);
    const statementDate = monthEnd(opened);
    const repayDate = addDays(statementDate, 1);
    const [header] = (
      await db.query<{ id: string }>(
        `insert into public.debt_repayments (user_id, kind, source_wallet_id, debt_wallet_id, amount, principal_amount, interest_amount, occurred_on)
         values ($1,'repayment',$2,$3,19000000,19000000,0,$4) returning id`,
        [user, source, wallet, repayDate],
      )
    ).rows;
    await db.query(
      `insert into public.transactions (user_id, wallet_id, type, amount, occurred_on, debt_repayment_id)
       values ($1,$2,'transfer_out',19000000,$4,$5), ($1,$3,'transfer_in',19000000,$4,$5)`,
      [user, source, wallet, repayDate, header.id],
    );
    await catchUp(user, wallet);
    const first = (await charges(wallet))[0];
    expect(first.status).toBe("charged");
    const days = BigInt(daysBetween(opened, statementDate) + 1);
    expect(Number(first.amount)).toBe(Number((BigInt(20_000_000) * BigInt(24) * days + BigInt(18250)) / BigInt(36500)));
    const due = (
      await db.query<{ d: string }>(
        "select due_date::text as d from public.debt_statements where wallet_id = $1 and statement_date = $2",
        [wallet, statementDate],
      )
    ).rows[0].d;
    expect(first.posted_on).toBe(addDays(due, 1));
    expect(due).toBe(addDays(statementDate, 15));
  });

  it("only charges completed periods and never double counts across runs", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const wallet = await createDebt(user, { opening: 1_000_000, opened: today });
    await catchUp(user, wallet);
    expect(await charges(wallet)).toHaveLength(0);
  });
});

describe("repayments", () => {
  async function setup() {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = monthStart(today, -2);
    const wallet = await createDebt(user, { opening: 10_000_000, opened });
    const source = await cash(user, 100_000_000);
    await catchUp(user, wallet);
    const rows = await charges(wallet);
    const interest = rows.reduce((s, r) => s + Number(r.amount), 0);
    return { user, today, wallet, source, interest };
  }

  const repay = (user: string, args: unknown[]) =>
    asUser(db, user, (q) =>
      q<{ id: string }>("select public.create_debt_repayment($1,$2,$3,$4,$5,$6,$7,$8) as id", args),
    );

  it("splits principal and interest across linked transfer legs", async () => {
    const { user, today, wallet, source, interest } = await setup();
    expect(interest).toBeGreaterThan(0);
    const before = await balance(source);
    const [row] = await repay(user, [source, wallet, interest + 1_000_000, 1_000_000, interest, today, "note", null]);
    expect(await balance(source)).toBe(before - interest - 1_000_000);
    expect(await balance(wallet)).toBe(-(10_000_000 + interest) + interest + 1_000_000);
    const legs = (
      await db.query<{ type: string; transfer_id: string | null }>(
        "select type, transfer_id from public.transactions where debt_repayment_id = $1 order by type",
        [row.id],
      )
    ).rows;
    expect(legs.map((l) => l.type)).toEqual(["transfer_in", "transfer_out"]);
    expect(legs.every((l) => l.transfer_id === null)).toBe(true);
    const overview = await asUser(db, user, (q) =>
      q<{ principal: string; charged_interest: string; outstanding: string }>("select * from public.debt_overview()"),
    );
    expect(Number(overview[0].charged_interest)).toBe(0);
    expect(Number(overview[0].principal)).toBe(9_000_000);
    expect(Number(overview[0].outstanding)).toBe(9_000_000);
  });

  it("rejects bad allocations, dates, sources and funds", async () => {
    const { user, today, wallet, source, interest } = await setup();
    await expect(repay(user, [source, wallet, 1000, 400, 500, today, null, null])).rejects.toThrow(
      /allocation mismatch/,
    );
    await expect(repay(user, [source, wallet, 1000, 0, 1000 + interest + 1, today, null, null])).rejects.toThrow();
    await expect(repay(user, [source, wallet, interest + 1, 0, interest + 1, today, null, null])).rejects.toThrow(
      /Interest exceeds/,
    );
    await expect(repay(user, [source, wallet, 10_000_001, 10_000_001, 0, today, null, null])).rejects.toThrow(
      /Principal exceeds/,
    );
    await expect(repay(user, [source, wallet, 1000, 1000, 0, addDays(today, -1), null, null])).rejects.toThrow(
      /dated today/,
    );
    const savings = await cash(user, 5_000_000, "savings");
    await expect(repay(user, [savings, wallet, 1000, 1000, 0, today, null, null])).rejects.toThrow(
      /source not allowed/,
    );
    const poor = await cash(user, 500);
    await expect(repay(user, [poor, wallet, 1000, 1000, 0, today, null, null])).rejects.toThrow(/Insufficient funds/);
    const other = await createDebt(user, { opening: 100, opened: today });
    await expect(repay(user, [other, wallet, 100, 100, 0, today, null, null])).rejects.toThrow(/source not allowed/);
    await expect(repay(user, [source, source, 100, 100, 0, today, null, null])).rejects.toThrow(/must differ/);
    await expect(repay(user, [source, savings, 100, 100, 0, today, null, null])).rejects.toThrow(/not a debt account/);
    expect(await balance(source)).toBe(100_000_000);
  });

  it("checks the source balance including future-dated spending", async () => {
    const { user, today, wallet, source } = await setup();
    const tight = await cash(user, 1_000_000);
    await asUser(db, user, (q) =>
      q("select public.create_transaction($1,'expense',900000,$2)", [tight, addDays(today, 5)]),
    );
    await expect(repay(user, [tight, wallet, 500_000, 500_000, 0, today, null, null])).rejects.toThrow(
      /Insufficient funds/,
    );
    await repay(user, [tight, wallet, 100_000, 100_000, 0, today, null, null]);
    expect(source).toBeTruthy();
  });

  it("rolls back the repayment header and both ledger legs if the second insert fails", async () => {
    const { user, today, wallet, source } = await setup();
    const before = [await balance(source), await balance(wallet)];
    await db.exec(`create function public.reject_test_debt_leg() returns trigger language plpgsql as $$
      begin
        if new.debt_repayment_id is not null and new.type = 'transfer_in' then raise exception 'test leg failure'; end if;
        return new;
      end $$;
      create trigger zz_test_leg before insert on public.transactions for each row execute function public.reject_test_debt_leg();`);
    try {
      await expect(repay(user, [source, wallet, 1000, 1000, 0, today, null, null])).rejects.toThrow(/test leg failure/);
      expect([await balance(source), await balance(wallet)]).toEqual(before);
      expect(
        (await db.query("select id from public.debt_repayments where debt_wallet_id = $1", [wallet])).rows,
      ).toEqual([]);
    } finally {
      await db.exec("drop trigger zz_test_leg on public.transactions; drop function public.reject_test_debt_leg();");
    }
  });

  it("is idempotent on the key", async () => {
    const { user, today, wallet, source } = await setup();
    const first = await repay(user, [source, wallet, 1000, 1000, 0, today, null, "repay-key-0001"]);
    const second = await repay(user, [source, wallet, 1000, 1000, 0, today, null, "repay-key-0001"]);
    expect(second[0].id).toBe(first[0].id);
    await expect(repay(user, [source, wallet, 2000, 2000, 0, today, null, "repay-key-0001"])).rejects.toThrow(
      /different request/,
    );
    expect(
      (await db.query("select * from public.debt_repayments where debt_wallet_id = $1", [wallet])).rows,
    ).toHaveLength(1);
  });

  it("makes repayments and legs append-only and reverses them with opposite legs", async () => {
    const { user, today, wallet, source } = await setup();
    const [row] = await repay(user, [source, wallet, 2_000_000, 2_000_000, 0, today, null, null]);
    await expect(db.query("update public.debt_repayments set amount = 1 where id = $1", [row.id])).rejects.toThrow(
      /append-only/,
    );
    await expect(db.query("delete from public.debt_repayments where id = $1", [row.id])).rejects.toThrow(/append-only/);
    for (const walletId of [source, wallet]) {
      await expect(
        asUser(db, user, (q) =>
          q(
            "select public.delete_transaction(id) from public.transactions where debt_repayment_id = $1 and wallet_id = $2",
            [row.id, walletId],
          ),
        ),
      ).rejects.toThrow(/cannot be changed/);
    }
    const sourceBefore = await balance(source);
    const debtBefore = await balance(wallet);
    const [rev] = await asUser(db, user, (q) =>
      q<{ id: string }>("select public.reverse_debt_repayment($1) as id", [row.id]),
    );
    expect(await balance(source)).toBe(sourceBefore + 2_000_000);
    expect(await balance(wallet)).toBe(debtBefore - 2_000_000);
    await expect(asUser(db, user, (q) => q("select public.reverse_debt_repayment($1)", [row.id]))).rejects.toThrow(
      /already reversed/,
    );
    await expect(asUser(db, user, (q) => q("select public.reverse_debt_repayment($1)", [rev.id]))).rejects.toThrow(
      /cannot be reversed/,
    );
    const overview = await asUser(db, user, (q) => q<{ principal: string }>("select * from public.debt_overview()"));
    expect(Number(overview[0].principal)).toBeGreaterThanOrEqual(10_000_000);
  });

  it("lets interest be repaid separately and keeps reports' transfer semantics", async () => {
    const { user, today, wallet, source, interest } = await setup();
    await repay(user, [source, wallet, interest, 0, interest, today, null, null]);
    const types = (
      await db.query<{ type: string }>(
        "select distinct type from public.transactions where debt_repayment_id is not null",
      )
    ).rows;
    expect(types.map((t) => t.type).sort()).toEqual(["transfer_in", "transfer_out"]);
    const overview = await asUser(db, user, (q) =>
      q<{ charged_interest: string; principal: string }>("select * from public.debt_overview()"),
    );
    expect(Number(overview[0].charged_interest)).toBe(0);
    expect(Number(overview[0].principal)).toBe(10_000_000);
    const [summary] = await asUser(db, user, (q) =>
      q<{ expense: string }>("select expense::text from public.finance_summary('1900-01-01',$1)", [today]),
    );
    const [details] = await asUser(db, user, (q) =>
      q<{ interest_expense: string; debt_payments: string; liabilities: string }>(
        "select interest_expense::text,debt_payments::text,liabilities::text from public.finance_details('1900-01-01',$1)",
        [today],
      ),
    );
    expect(Number(summary.expense)).toBe(interest);
    expect(Number(details.interest_expense)).toBe(interest);
    expect(Number(details.debt_payments)).toBe(interest);
    expect(Number(details.liabilities)).toBe(10_000_000);
  });
});

describe("statements and status", () => {
  it("derives paid, late and overdue status without double counting across cycles", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = monthStart(today, -3);
    const wallet = await createDebt(user, { opening: 10_000_000, opened, rate: 0 });
    await catchUp(user, wallet);
    const rows = await asUser(db, user, (q) =>
      q<{ status: string; remaining: string; statement_balance: string; due_date: string; statement_date: string }>(
        "select status, remaining::text, statement_balance::text, due_date::text, statement_date::text from public.debt_statements($1)",
        [wallet],
      ),
    );
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.every((r) => Number(r.statement_balance) === 10_000_000)).toBe(true);
    const latest = rows[0];
    const overview = await asUser(db, user, (q) =>
      q<{ overdue_amount: string | null; next_due_amount: string | null }>("select * from public.debt_overview()"),
    );
    if (latest.due_date < today) {
      expect(latest.status).toBe("overdue");
      expect(Number(overview[0].overdue_amount)).toBe(10_000_000);
    } else {
      expect(Number(overview[0].next_due_amount)).toBe(10_000_000);
    }
    const source = await cash(user, 20_000_000);
    await asUser(db, user, (q) =>
      q("select public.create_debt_repayment($1,$2,10000000,10000000,0,$3)", [source, wallet, today]),
    );
    const after = await asUser(db, user, (q) =>
      q<{ status: string; remaining: string }>("select * from public.debt_statements($1)", [wallet]),
    );
    expect(Number(after[0].remaining)).toBe(0);
    const [settled] = await asUser(db, user, (q) =>
      q<{ overdue_amount: number; next_due_amount: number }>(
        "select overdue_amount,next_due_amount from public.debt_overview()",
      ),
    );
    expect(Number(settled.overdue_amount)).toBe(0);
    expect(Number(settled.next_due_amount)).toBe(0);
    expect(after[0].status).toMatch(/paid_late|paid/);
    expect(after.slice(1).every((r) => r.status === "overdue" || r.status === "paid_late" || r.status === "paid")).toBe(
      true,
    );
  });

  it("caps the due date at the next statement date with clamped days", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = monthStart(today, -3);
    const wallet = await createDebt(user, { opened, statementDay: 28, dueDay: 31, rate: 0 });
    await catchUp(user, wallet);
    const rows = (
      await db.query<{ statement_date: string; due_date: string }>(
        "select statement_date::text, due_date::text from public.debt_statements where wallet_id = $1 order by statement_date",
        [wallet],
      )
    ).rows;
    expect(rows.length).toBeGreaterThan(0);
    for (const [i, row] of rows.entries()) {
      expect(row.due_date > row.statement_date).toBe(true);
      const next = rows[i + 1];
      if (next) expect(row.due_date <= next.statement_date).toBe(true);
    }
  });
});

describe("terms", () => {
  // The statement day is tomorrow's day of month, so no statement closes between the opening date and today.
  async function openFixture() {
    const user = await newUser();
    const today = await todayOf(user);
    const opened = addDays(today, -10);
    const wallet = await createDebt(user, {
      opening: 10_000_000,
      opened,
      statementDay: new Date(toMs(addDays(today, 1))).getUTCDate(),
    });
    const call = (date: string, compounding = "simple", frequency = "monthly", rate = 12) =>
      asUser(db, user, (q) =>
        q<{ id: string }>("select public.set_debt_terms($1,$2,$3,'annual',$4,$5) as id", [
          wallet,
          date,
          rate,
          compounding,
          frequency,
        ]),
      );
    return { user, today, opened, wallet, call };
  }

  it("rejects dates that are not after the latest terms or are in the future", async () => {
    const { today, opened, call } = await openFixture();
    await expect(call(opened)).rejects.toThrow(/Debt terms must start/);
    await expect(call(addDays(today, 1))).rejects.toThrow(/Debt terms must start/);
  });

  it("stores a valid rate change with its own id and rate", async () => {
    const { opened, wallet, call } = await openFixture();
    const effectiveFrom = addDays(opened, 3);
    const [row] = await call(effectiveFrom, "simple", "monthly", 18);
    expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
    const stored = (
      await db.query<{ rate: string }>("select rate::text from public.debt_terms where id = $1 and wallet_id = $2", [
        row.id,
        wallet,
      ])
    ).rows;
    expect(stored.map((r) => Number(r.rate))).toEqual([18]);
  });

  it("only changes the method at the start of a settled period", async () => {
    const { opened, call } = await openFixture();
    // Unsettled, not the first day of the period and without terms of its own.
    await expect(call(addDays(opened, 3), "compound", "monthly", 18)).rejects.toThrow(/start of a settled period/);
  });
});

describe("catch-up completeness and guards", () => {
  it("reports pending work until every due period is written", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const wallet = await createDebt(user, { opening: 1_000_000, opened: addDays(today, -5), frequency: "daily" });
    const pending = async () =>
      (
        await db.query<{ pending: boolean }>(
          "select finance_private.debt_catch_up_pending($1,$2,$3::date) as pending",
          [user, wallet, today],
        )
      ).rows[0].pending;
    const overviewFlag = async () =>
      (await asUser(db, user, (q) => q<{ catch_up_pending: boolean }>("select * from public.debt_overview()")))[0]
        .catch_up_pending;
    expect(await pending()).toBe(true);
    expect(await overviewFlag()).toBe(true);
    const [result] = await asUser(db, user, (q) =>
      q<{ processed: number; pending: boolean }>("select * from public.catch_up_debts()"),
    );
    expect(result.processed).toBeGreaterThanOrEqual(5);
    expect(result.pending).toBe(false);
    expect(await pending()).toBe(false);
    expect(await overviewFlag()).toBe(false);
  });

  it("rejects repayments dated in a closed interest period", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const wallet = await createDebt(user, { opening: 5_000_000, opened: monthStart(today, -3) });
    const source = await cash(user, 10_000_000);
    await catchUp(user, wallet);
    const closed = (
      await db.query<{ d: string }>("select finance_private.debt_closed_through($1,$2)::text as d", [user, wallet])
    ).rows[0].d;
    expect(closed < today).toBe(true);
    const [header] = (
      await db.query<{ id: string }>(
        `insert into public.debt_repayments (user_id, kind, source_wallet_id, debt_wallet_id, amount, principal_amount, interest_amount, occurred_on)
         values ($1,'repayment',$2,$3,1000,1000,0,$4) returning id`,
        [user, source, wallet, closed],
      )
    ).rows;
    await expect(
      db.query(
        `insert into public.transactions (user_id, wallet_id, type, amount, occurred_on, debt_repayment_id)
         values ($1,$2,'transfer_in',1000,$3,$4)`,
        [user, wallet, closed, header.id],
      ),
    ).rejects.toThrow(/Interest period closed/);
  });

  it("refuses a purchase that would push the debt past the safe integer limit", async () => {
    const user = await newUser();
    const today = await todayOf(user);
    const wallet = await createDebt(user, { opening: 9_007_199_254_740_000, opened: today, rate: 0 });
    await asUser(db, user, (q) => q("select public.create_transaction($1,'expense',500,$2)", [wallet, today]));
    await expect(
      asUser(db, user, (q) => q("select public.create_transaction($1,'expense',1000,$2)", [wallet, today])),
    ).rejects.toThrow(/limit exceeded/);
  });

  it("keeps a user's own 'Interest expense' category and adds a differently named system one", async () => {
    const user = await newUser();
    await db.query("delete from public.categories where user_id = $1 and system_key = 'interest_expense'", [user]);
    await db.query("insert into public.categories (user_id, kind, name) values ($1,'expense','Interest expense')", [
      user,
    ]);
    await db.query("select finance_private.ensure_interest_expense_category($1)", [user]);
    await db.query("select finance_private.ensure_interest_expense_category($1)", [user]);
    const rows = (
      await db.query<{ name: string; system_key: string | null }>(
        "select name, system_key from public.categories where user_id = $1 and name ilike 'Interest expense%' order by name",
        [user],
      )
    ).rows;
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.system_key === "interest_expense")).toHaveLength(1);
    expect(rows.find((r) => r.system_key === null)?.name).toBe("Interest expense");
  });

  it("does not expose the wallet guard trigger function to public or anon", async () => {
    const { rows } = await db.query<{ anon: boolean; pub: boolean }>(
      `select has_function_privilege('anon','public.wallets_guard_immutable()','execute') as anon,
        exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
          where p.oid = 'public.wallets_guard_immutable()'::regprocedure and a.grantee = 0) as pub`,
    );
    expect(rows[0]).toEqual({ anon: false, pub: false });
  });
});
