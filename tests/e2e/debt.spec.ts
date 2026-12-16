import { expect, test } from "@playwright/test";
import { signIn, skipWithoutLocalAccount } from "./support/auth";

skipWithoutLocalAccount();

test("configures daily interest and shows the credited amount in wallet history", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  if (!baseURL) throw new Error("Playwright base URL is required");
  await signIn(page, baseURL);
  const name = `Interest bank ${Date.now()}-${test.info().project.name}`;
  await page.goto("/en/wallets");
  await page.getByRole("button", { name: "New wallet" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.getByLabel("Opening balance", { exact: true }).fill("10000000");
  await dialog.getByLabel("Type", { exact: true }).selectOption("bank");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  const walletCard = page.locator('[data-slot="card"]').filter({ has: page.getByRole("link", { name, exact: true }) });
  await walletCard.getByRole("button", { name: "Set up interest" }).click();
  const dateField = dialog.getByLabel("Effective from");
  const previousDay = new Date(`${await dateField.inputValue()}T00:00:00Z`);
  previousDay.setUTCDate(previousDay.getUTCDate() - 1);
  await dateField.fill(previousDay.toISOString().slice(0, 10));
  await dialog.getByLabel("Interest rate (%)", { exact: true }).fill("6");
  await dialog.getByLabel("Credited", { exact: true }).selectOption("daily");
  await dialog.getByRole("button", { name: "Interest settings", exact: true }).click();
  await walletCard.getByRole("button", { name: "Interest history" }).click();
  await expect(dialog.getByText("+VND 1,644", { exact: true })).toBeVisible();
});

test("records a card purchase, validates a repayment and reverses it", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  if (!baseURL) throw new Error("Playwright base URL is required");
  await signIn(page, baseURL);
  const suffix = `${Date.now()}-${test.info().project.name}`;
  const source = `Funding ${suffix}`;
  const card = `Card ${suffix}`;
  await page.goto("/en/wallets");
  await page.getByRole("button", { name: "New wallet" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill(source);
  await dialog.getByLabel("Opening balance", { exact: true }).fill("1000000");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("link", { name: source })).toBeVisible();

  await page.goto("/en/debts");
  await page.getByRole("button", { name: "New debt" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill(card);
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.getByRole("link", { name: card, exact: true }).click();
  await page.getByRole("button", { name: "Record purchase" }).click();
  await dialog.getByLabel("Amount", { exact: true }).fill("150000");
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: "Record repayment" })).toBeVisible();

  await page.getByRole("button", { name: "Record repayment" }).click();
  await dialog.getByLabel("Source wallet").selectOption({ label: source });
  await dialog.getByLabel("Total repayment").fill("40000");
  const confirm = dialog.getByRole("button", { name: "Confirm repayment" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Principal", { exact: true }).fill("40000");
  await confirm.click();
  await expect(page.getByRole("button", { name: "Reverse repayment" })).toBeVisible();
  await expect(page.getByText("VND 110,000", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Reverse repayment" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Reverse repayment" }).click();
  await expect(page.getByText("Reversed", { exact: true })).toBeVisible();
  await expect(page.getByText("VND 150,000", { exact: true }).first()).toBeVisible();
});
