import { describe, expect, it } from "vitest";
import { assertNoLocalSupabaseOnVercel, findLocalSupabaseProblem } from "./hosted-env";

describe("findLocalSupabaseProblem", () => {
  it.each([
    "http://127.0.0.1:54321",
    "http://localhost:54321",
    "https://LOCALHOST",
    "http://0.0.0.0:54321",
    "http://[::1]:54321",
  ])("rejects %s on Vercel", (supabaseUrl) => {
    expect(findLocalSupabaseProblem({ supabaseUrl, vercelEnv: "production" })).toMatch(/local address/);
  });

  it("names the Vercel environment in the message", () => {
    expect(findLocalSupabaseProblem({ supabaseUrl: "http://127.0.0.1:54321", vercelEnv: "preview" })).toContain(
      '"preview"',
    );
  });

  it("allows a hosted Supabase URL on Vercel", () => {
    expect(
      findLocalSupabaseProblem({ supabaseUrl: "https://abcd1234.supabase.co", vercelEnv: "production" }),
    ).toBeNull();
  });

  it("allows local URLs outside Vercel (local dev, CI build with placeholders)", () => {
    expect(findLocalSupabaseProblem({ supabaseUrl: "http://127.0.0.1:54321" })).toBeNull();
  });

  it("does not throw on missing or malformed URLs (schema validation reports those)", () => {
    expect(findLocalSupabaseProblem({ vercelEnv: "production" })).toBeNull();
    expect(findLocalSupabaseProblem({ supabaseUrl: "not a url", vercelEnv: "production" })).toBeNull();
  });

  it("does not treat lookalike hosts as local", () => {
    expect(
      findLocalSupabaseProblem({ supabaseUrl: "https://localhost.evil.example", vercelEnv: "production" }),
    ).toBeNull();
  });
});

describe("assertNoLocalSupabaseOnVercel", () => {
  it("throws for a local URL on Vercel and passes otherwise", () => {
    expect(() =>
      assertNoLocalSupabaseOnVercel({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", VERCEL_ENV: "production" }),
    ).toThrow(/Vercel/);
    expect(() => assertNoLocalSupabaseOnVercel({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" })).not.toThrow();
  });
});
