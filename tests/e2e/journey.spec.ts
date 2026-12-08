import { expect, test, type Page } from "@playwright/test";

const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON_KEY = process.env.E2E_SUPABASE_ANON_KEY ?? "";
const EMAIL = process.env.E2E_EMAIL ?? "";
const PASSWORD = process.env.E2E_PASSWORD ?? "";

test.skip(
  !ANON_KEY || !EMAIL || !PASSWORD,
  "Set E2E_SUPABASE_ANON_KEY, E2E_EMAIL and E2E_PASSWORD (local stack only).",
);

// Google OAuth cannot run headless, so sign in with a password on the LOCAL stack and hand the session to the app as a cookie.
async function signIn(page: Page, baseURL: string) {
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

test.describe.configure({ mode: "serial" });

test("core journey: wallet, income, expense, transfer, task, timer, dashboard", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await signIn(page, baseURL!);
  const suffix = `${Date.now().toString().slice(-6)}${test.info().project.name[0]}`;
  const a = `Cash ${suffix}`;
  const b = `Bank ${suffix}`;

  await page.goto("/en/wallets");
  const walletTypeFilter = page.getByRole("combobox", { name: "Type", exact: true });
  await expect(walletTypeFilter).toHaveValue("");
  if (test.info().project.name === "desktop") {
    await expect(walletTypeFilter).toHaveCSS("align-items", "center");
  } else {
    await expect(walletTypeFilter).toHaveCSS("appearance", "none");
  }
  for (const [name, opening] of [
    [a, "1.000.000"],
    [b, "0"],
  ]) {
    await page.getByRole("button", { name: "New wallet" }).click();
    await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill(name);
    await page.getByRole("dialog").getByLabel("Opening balance", { exact: true }).fill(opening);
    if (name === b) {
      const walletType = page.getByRole("dialog").getByLabel("Type", { exact: true });
      if (test.info().project.name === "desktop") {
        await expect(walletType).toHaveCSS("appearance", "base-select");
        await walletType.press("Space");
        await expect(page.locator("select:open")).toHaveCount(1);
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        await expect(walletType).toHaveValue("bank");
      } else {
        await expect(walletType).toHaveCSS("appearance", "none");
        await walletType.selectOption("bank");
      }
    }
    await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
    await expect(page.getByRole("link", { name })).toBeVisible();
  }

  await page.goto("/en/transactions");
  await page.getByRole("button", { name: "New transaction" }).click();
  await page.getByRole("dialog").getByLabel("Amount", { exact: true }).fill("500.000");
  await page.getByRole("dialog").getByLabel("Wallet", { exact: true }).selectOption({ label: a });
  await page.getByRole("dialog").getByLabel("Description", { exact: true }).fill(`Salary ${suffix}`);
  await page.getByRole("dialog").getByText("Income", { exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Add" }).click();
  await expect(page.getByText(`Salary ${suffix}`, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "New transaction" }).click();
  const expenseAmount = page.getByRole("dialog").getByLabel("Amount", { exact: true });
  await expenseAmount.pressSequentially("120000");
  await expect(expenseAmount).toHaveValue("120.000");
  await page.getByRole("dialog").getByLabel("Wallet", { exact: true }).selectOption({ label: a });
  await page.getByRole("dialog").getByLabel("Description", { exact: true }).fill(`Lunch ${suffix}`);
  await page.getByRole("dialog").getByRole("button", { name: "Add" }).click();
  await expect(page.getByText(`Lunch ${suffix}`, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Transfer" }).click();
  await page.getByRole("dialog").getByLabel("Amount", { exact: true }).fill("300000");
  await page.getByRole("dialog").getByLabel("From wallet", { exact: true }).selectOption({ label: a });
  await page.getByRole("dialog").getByLabel("To wallet", { exact: true }).selectOption({ label: b });
  await page.getByRole("dialog").getByRole("button", { name: "Transfer" }).click();
  await expect(page.getByText("Transfer out").first()).toBeVisible();

  await page.goto("/en/wallets");
  // 1,000,000 + 500,000 - 120,000 - 300,000 = 1,080,000 ; bank = 300,000
  await expect(
    page
      .locator("div", { has: page.getByRole("link", { name: a, exact: true }) })
      .getByText("VND 1,080,000")
      .first(),
  ).toBeVisible();
  await expect(
    page
      .locator("div", { has: page.getByRole("link", { name: b, exact: true }) })
      .getByText("VND 300,000")
      .first(),
  ).toBeVisible();

  await page.goto("/en/tasks?view=all");
  await page.getByRole("button", { name: "New task" }).click();
  await page.getByRole("dialog").getByLabel("Title", { exact: true }).fill(`Task ${suffix}`);
  await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
  await expect(page.getByText(`Task ${suffix}`)).toBeVisible();
  await page.getByRole("button", { name: "Mark as completed" }).first().click();
  await expect(page.getByRole("button", { name: "Reopen" }).first()).toBeVisible();

  await page.goto("/en/time");
  await page.getByRole("button", { name: "Start timer" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("button", { name: "Start timer" })).toBeVisible();

  await page.goto("/vi");
  if (test.info().project.name === "mobile") {
    await page.getByRole("button", { name: "M\u1edf menu" }).click();
  }
  await expect(page.getByText("DailyPilot", { exact: true }).filter({ visible: true })).toHaveCSS(
    "text-transform",
    "none",
  );
  await page.goto("/en");
  await expect(page.getByText("Net cash flow")).toBeVisible();
  await expect(page.getByText("Total balance")).toBeVisible();
  await page.goto("/en/insights");
  await expect(page.getByText("How metrics are calculated")).toBeVisible();
});
