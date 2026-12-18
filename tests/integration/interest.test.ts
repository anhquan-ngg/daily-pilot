import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asAnon, asUser, createDatabase, createUser } from "./support/db";

let db: PGlite;
let owner: string;
let other: string;
let today: string;

beforeAll(async () => {
  db = await createDatabase();
  owner = await createUser(db, "interest-owner@example.test");
  other = await createUser(db, "interest-other@example.test");
  today = (await db.query<{ day: string }>("select finance_private.today($1)::text as day", [owner])).rows[0].day;
});
afterAll(async () => db?.close());

async function wallet(name: string, balance: number, type = "bank") {
  return (
    await asUser(db, owner, (q) =>
      q<{ id: string }>(
        "insert into public.wallets (user_id,name,type,opening_balance) values ($1,$2,$3,$4) returning id",
        [owner, name, type, balance],
      ),
    )
  )[0].id;
}

async function terms(id: string, from: string, rate: string, ratePeriod: string, method: string, frequency: string) {
  return asUser(db, owner, (q) =>
    q("select public.set_interest_terms($1,$2,true,$3,$4,$5,$6)", [id, from, rate, ratePeriod, method, frequency]),
  );
}

async function dayOffset(days: number) {
  return (await db.query<{ day: string }>("select ($1::date + $2::integer)::text as day", [today, days])).rows[0].day;
}

async function postingAmounts(id: string) {
  return (
    await asUser(db, owner, (q) =>
      q<{ amount: string }>(
        "select amount::text from public.interest_postings where wallet_id = $1 order by period_start",
        [id],
      ),
    )
  ).map((row) => Number(row.amount));
}

describe("asset interest", () => {
  it.each([
    ["daily_balance", "annual", "6", 64_110],
    ["daily_balance", "monthly", "0.5", 64_110],
    ["period_end_balance", "annual", "6", 76_438],
  ])("posts %s with a %s rate once", async (method, ratePeriod, rate, expected) => {
    const id = await wallet(`${method} ${ratePeriod}`, 10_000_000);
    const { start, deposit, next } = (
      await db.query<{ start: string; deposit: string; next: string }>(
        `select (date_trunc('month', $1::date::timestamp) - interval '1 month')::date::text as start,
        (date_trunc('month', $1::date::timestamp) - interval '1 month' + interval '15 days')::date::text as deposit,
        date_trunc('month', $1::date::timestamp)::date::text as next`,
        [today],
      )
    ).rows[0];
    // Choose the most recent January (within the authorized one-year lookback).
    const january = (
      await db.query<{ start: string; deposit: string; next: string }>(
        `select d::text as start, (d + 15)::text as deposit, (d + interval '1 month')::date::text as next
        from (select make_date(extract(year from $1::date)::integer - case when extract(month from $1::date) = 1 then 1 else 0 end, 1, 1) d) y`,
        [today],
      )
    ).rows[0];
    const period = january.start >= (await dayOffset(-366)) ? january : { start, deposit, next };
    await asUser(db, owner, (q) => q("select public.create_transaction($1,'income',5000000,$2)", [id, period.deposit]));
    await terms(id, period.start, rate, ratePeriod, method, "monthly");
    for (let i = 0; i < 2; i++) {
      await db.query("select finance_private.catch_up_asset_wallet($1,$2,$3,1)", [owner, id, period.next]);
    }
    const length = Number(
      (await db.query<{ days: number }>("select $2::date - $1::date as days", [period.start, period.next])).rows[0]
        .days,
    );
    const amount =
      length === 31
        ? expected
        : Math.round(
            ((method === "daily_balance" ? 10_000_000 * 15 + 15_000_000 * (length - 15) : 15_000_000 * length) * 0.06) /
              365,
          );
    expect(await postingAmounts(id)).toEqual([amount]);
    const [row] = await asUser(db, owner, (q) =>
      q<{ balance: string; day: string }>(
        `select b.balance::text, t.occurred_on::text as day from public.wallet_balances b
        join public.transactions t on t.wallet_id = b.wallet_id and t.interest_posting_id is not null where b.wallet_id = $1`,
        [id],
      ),
    );
    expect(Number(row.balance)).toBe(15_000_000 + amount);
    expect(row.day).toBe(period.next);
  });

  it("carries a fractional remainder and includes prior credits in daily interest", async () => {
    const id = await wallet("Daily credits", 10_000_000, "e_wallet");
    await terms(id, await dayOffset(-2), "6", "annual", "daily_balance", "daily");
    await asUser(db, owner, (q) => q("select public.catch_up_interest()"));
    expect(await postingAmounts(id)).toEqual([1644, 1644]);
    const rows = await db.query<{ numerator: string; carry_out: string }>(
      "select numerator::text,carry_out::text from public.interest_postings where wallet_id=$1 order by period_start",
      [id],
    );
    expect(rows.rows.map((r) => [Number(r.numerator), Number(r.carry_out)])).toEqual([
      [60_000_000, -6_000],
      [60_009_864, -2_136],
    ]);
  });

  it("runs the scheduler twice without posting a completed period twice", async () => {
    const id = await wallet("Scheduled interest", 10_000_000);
    await terms(id, await dayOffset(-1), "6", "annual", "daily_balance", "daily");
    await db.query("select finance_private.run_finance_catch_up()");
    await db.query("select finance_private.run_finance_catch_up()");
    expect(await postingAmounts(id)).toEqual([1644]);
    const { rows } = await db.query<{ failed: number }>(
      "select sum(owners_failed)::int as failed from finance_private.finance_job_runs",
    );
    expect(rows[0].failed).toBe(0);
    await expect(asUser(db, owner, (q) => q("select finance_private.run_finance_catch_up()"))).rejects.toThrow(
      /permission denied/i,
    );
  });

  it("uses the actual leap-day count, freezes closed balances and isolates history", async () => {
    const id = await wallet("Leap-year savings", 10_000_000, "savings");
    await db.query(
      `insert into public.interest_terms(user_id,wallet_id,effective_from,enabled,rate,rate_period,balance_method,posting_frequency)
      values ($1,$2,'2028-02-01',true,6,'annual','daily_balance','monthly')`,
      [owner, id],
    );
    await db.query("select finance_private.catch_up_asset_wallet($1,$2,'2028-03-01',1)", [owner, id]);
    expect(await postingAmounts(id)).toEqual([47_671]);
    await expect(
      asUser(db, owner, (q) => q("select public.create_transaction($1,'expense',1,'2028-02-29')", [id])),
    ).rejects.toThrow(/period closed/i);
    expect(
      await asUser(db, other, (q) => q("select id from public.interest_postings where wallet_id=$1", [id])),
    ).toEqual([]);
    await expect(asUser(db, other, (q) => q("select public.preview_interest($1)", [id]))).rejects.toThrow(/not found/i);
    await expect(asAnon(db, (q) => q("select public.catch_up_interest()"))).rejects.toThrow(/permission denied/i);
    await expect(asUser(db, owner, (q) => q("select finance_private.catch_up($1)", [other]))).rejects.toThrow(
      /permission denied/i,
    );
  });

  it("reports pending periods after a capped catch-up and clears them once done", async () => {
    const id = await wallet("Capped interest", 10_000_000);
    await terms(id, await dayOffset(-3), "6", "annual", "daily_balance", "daily");
    const pending = async () =>
      (
        await db.query<{ pending: boolean }>("select finance_private.asset_period_pending($1,$2,$3::date) as pending", [
          owner,
          id,
          today,
        ])
      ).rows[0].pending;
    await db.query("select finance_private.catch_up_asset_wallet($1,$2,$3::date,1)", [owner, id, today]);
    expect(await pending()).toBe(true);
    const [result] = await asUser(db, owner, (q) =>
      q<{ processed: number; pending: boolean }>("select * from public.catch_up_interest()"),
    );
    expect(result.pending).toBe(false);
    expect(await pending()).toBe(false);
  });

  it("retries an owner whose scheduled run failed before sweeping on", async () => {
    const id = await wallet("Retried interest", 10_000_000);
    await terms(id, await dayOffset(-1), "6", "annual", "daily_balance", "daily");
    await db.exec(`create function public.fail_interest_post_test() returns trigger language plpgsql as $$
      begin raise exception 'test posting failure'; end $$;
      create trigger zz_fail_interest_post before insert on public.interest_postings
      for each row execute function public.fail_interest_post_test();`);
    try {
      await db.query("select finance_private.run_finance_catch_up()");
    } finally {
      await db.exec(
        "drop trigger zz_fail_interest_post on public.interest_postings; drop function public.fail_interest_post_test();",
      );
    }
    const queued = (await db.query<{ user_id: string }>("select user_id from finance_private.finance_job_retries"))
      .rows;
    expect(queued.map((r) => r.user_id)).toContain(owner);
    expect(await postingAmounts(id)).toEqual([]);
    await db.query("select finance_private.run_finance_catch_up()");
    expect((await db.query("select user_id from finance_private.finance_job_retries")).rows).toEqual([]);
    expect(await postingAmounts(id)).toEqual([1644]);
  });
});
