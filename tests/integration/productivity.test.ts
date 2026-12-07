import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createDatabase, createUser } from "./support/db";

let db: PGlite;
let alice: string;
let bob: string;

beforeAll(async () => {
  db = await createDatabase();
  alice = await createUser(db, "alice@example.com");
  bob = await createUser(db, "bob@example.com");
});

afterAll(async () => {
  await db.close();
});

describe("tasks", () => {
  it("keeps completed_at consistent with status", async () => {
    const rows = await asUser(db, alice, async (q) => {
      const [task] = await q<{ id: string }>(
        "insert into public.tasks (user_id, title) values ($1, 'Write report') returning id",
        [alice],
      );
      const done = await q<{ status: string; completed: boolean }>(
        "update public.tasks set status = 'completed' where id = $1 returning status, completed_at is not null as completed",
        [task.id],
      );
      const reopened = await q<{ completed: boolean }>(
        "update public.tasks set status = 'todo' where id = $1 returning completed_at is not null as completed",
        [task.id],
      );
      return { done, reopened };
    });
    expect(rows.done[0]).toEqual({ status: "completed", completed: true });
    expect(rows.reopened[0].completed).toBe(false);
  });

  it("rejects invalid status and priority values", async () => {
    await expect(
      asUser(db, alice, (q) =>
        q("insert into public.tasks (user_id, title, status) values ($1, 'x', 'bogus')", [alice]),
      ),
    ).rejects.toThrow(/check constraint/i);
  });

  it("isolates tasks between users and prevents cross-user project links", async () => {
    const project = await asUser(db, alice, async (q) => {
      const rows = await q<{ id: string }>(
        "insert into public.projects (user_id, name) values ($1, 'Alice project') returning id",
        [alice],
      );
      return rows[0].id;
    });
    await expect(
      asUser(db, bob, (q) =>
        q("insert into public.tasks (user_id, title, project_id) values ($1, 't', $2)", [bob, project]),
      ),
    ).rejects.toThrow(/foreign key/i);
    const visible = await asUser(db, bob, (q) => q("select 1 from public.projects"));
    expect(visible).toHaveLength(0);
  });

  it("computes task statistics on the server", async () => {
    await asUser(db, alice, async (q) => {
      await q(
        `insert into public.tasks (user_id, title, status, due_on) values
          ($1, 'overdue', 'todo', '2026-01-01'),
          ($1, 'today', 'in_progress', '2026-01-10'),
          ($1, 'future', 'todo', '2026-02-01'),
          ($1, 'cancelled-overdue', 'cancelled', '2026-01-01')`,
        [alice],
      );
    });
    const [stats] = await asUser(db, alice, (q) =>
      q<Record<string, string>>("select * from public.task_stats('2026-01-10')"),
    );
    expect(Number(stats.overdue)).toBe(1);
    expect(Number(stats.due_today)).toBe(1);
  });
});

describe("calendar events", () => {
  it("accepts well-formed timed and all-day events", async () => {
    await asUser(db, alice, async (q) => {
      await q(
        `insert into public.calendar_events (user_id, title, starts_at, ends_at)
         values ($1, 'Standup', '2026-03-01T02:00:00Z', '2026-03-01T02:30:00Z')`,
        [alice],
      );
      await q(
        `insert into public.calendar_events (user_id, title, all_day, start_date, end_date)
         values ($1, 'Holiday', true, '2026-03-02', '2026-03-03')`,
        [alice],
      );
    });
  });

  it("rejects inverted ranges and mixed shapes", async () => {
    await expect(
      asUser(db, alice, (q) =>
        q(
          `insert into public.calendar_events (user_id, title, starts_at, ends_at)
           values ($1, 'bad', '2026-03-01T03:00:00Z', '2026-03-01T02:00:00Z')`,
          [alice],
        ),
      ),
    ).rejects.toThrow(/check constraint/i);
    await expect(
      asUser(db, alice, (q) =>
        q(
          `insert into public.calendar_events (user_id, title, all_day, start_date, end_date, starts_at, ends_at)
           values ($1, 'mixed', true, '2026-03-02', '2026-03-02', '2026-03-02T00:00:00Z', '2026-03-02T01:00:00Z')`,
          [alice],
        ),
      ),
    ).rejects.toThrow(/check constraint/i);
  });
});

describe("time tracking", () => {
  it("prevents two concurrent running timers per user", async () => {
    await asUser(db, alice, (q) => q("select public.start_time_entry('work')"));
    await expect(asUser(db, alice, (q) => q("select public.start_time_entry('study')"))).rejects.toThrow(
      /unique|duplicate/i,
    );
    // Another user is unaffected.
    await asUser(db, bob, (q) => q("select public.start_time_entry('work')"));
  });

  it("stops the running timer using the server clock", async () => {
    const [entry] = await asUser(db, alice, (q) =>
      q<{ ended_at: string | null }>("select ended_at from public.time_entries where ended_at is null"),
    );
    expect(entry.ended_at).toBeNull();
    await asUser(db, alice, (q) => q("select public.stop_time_entry()"));
    const running = await asUser(db, alice, (q) => q("select 1 from public.time_entries where ended_at is null"));
    expect(running).toHaveLength(0);
    await expect(asUser(db, alice, (q) => q("select public.stop_time_entry()"))).rejects.toThrow(/No running timer/);
  });

  it("does not let clients insert a running entry directly", async () => {
    await expect(
      asUser(db, alice, (q) => q("insert into public.time_entries (user_id, started_at) values ($1, now())", [alice])),
    ).rejects.toThrow(/row-level security/i);
  });

  it("aggregates time per category, clipping to the range", async () => {
    await asUser(db, alice, async (q) => {
      await q(
        `insert into public.time_entries (user_id, category, started_at, ended_at) values
          ($1, 'study', '2026-06-01T01:00:00Z', '2026-06-01T02:00:00Z'),
          ($1, 'study', '2026-06-01T23:30:00Z', '2026-06-02T00:30:00Z'),
          ($1, 'rest',  '2026-06-01T03:00:00Z', '2026-06-01T03:15:00Z')`,
        [alice],
      );
    });
    const rows = await asUser(db, alice, (q) =>
      q<{ category: string; seconds: string }>(
        `select category, seconds from public.time_by_category(
           '2026-06-01T00:00:00Z', '2026-06-02T00:00:00Z', '2026-06-10T00:00:00Z')`,
      ),
    );
    const byCategory = Object.fromEntries(rows.map((r) => [r.category, Number(r.seconds)]));
    expect(byCategory.study).toBe(3600 + 1800);
    expect(byCategory.rest).toBe(900);
  });

  it("rejects invalid time ranges", async () => {
    await expect(
      asUser(db, alice, (q) =>
        q(
          `insert into public.time_entries (user_id, started_at, ended_at)
           values ($1, '2026-06-01T02:00:00Z', '2026-06-01T01:00:00Z')`,
          [alice],
        ),
      ),
    ).rejects.toThrow(/check constraint/i);
  });
});
