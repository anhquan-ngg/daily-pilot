import { expect, test, type Page } from "@playwright/test";

const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON_KEY = process.env.E2E_SUPABASE_ANON_KEY ?? "";
const EMAIL = process.env.E2E_EMAIL ?? "";
const PASSWORD = process.env.E2E_PASSWORD ?? "";

export function skipWithoutLocalAccount() {
  test.skip(
    !ANON_KEY || !EMAIL || !PASSWORD,
    "Set E2E_SUPABASE_ANON_KEY, E2E_EMAIL and E2E_PASSWORD (local stack only).",
  );
}

// Google OAuth cannot run headless, so sign in with a password on the LOCAL stack and hand the session to the app as a cookie.
export async function signIn(page: Page, baseURL: string) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  expect(res.ok).toBe(true);
  const session = await res.json();
  const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  await page.context().addCookies([{ name: `sb-${ref}-auth-token`, value, url: baseURL }]);
}
