import { expect, test, type Locator, type Page } from "@playwright/test";
import { signIn, skipWithoutLocalAccount } from "./support/auth";

skipWithoutLocalAccount();
test.describe.configure({ mode: "serial" });

const HOUR_PX = 48;

async function center(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Element is not visible");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.y };
}

async function mouseDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

async function createEvent(page: Page, title: string, start: string, end: string) {
  await page.getByRole("button", { name: "New event" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title", { exact: true }).fill(title);
  await dialog.getByLabel("Start", { exact: true }).fill(start);
  await dialog.getByLabel("End", { exact: true }).fill(end);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toBeHidden();
}

async function expectSchedule(page: Page, event: Locator, start: string, end: string) {
  await event.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Start", { exact: true })).toHaveValue(start);
  await expect(dialog.getByLabel("End", { exact: true })).toHaveValue(end);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

async function deleteEvent(page: Page, event: Locator) {
  await event.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(event).toHaveCount(0);
}

const timeColumn = (page: Page, day: string) => page.locator(`[data-drop-day="${day}"][data-drop-minutes]`);

// Hydration mismatches surface as uncaught page errors; the calendar renders dates in client components.
let pageErrors: string[] = [];
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
});
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
});

test("drag and drop reschedules events in the week and month views", async ({ page, baseURL }) => {
  test.skip(test.info().project.name !== "desktop", "Mouse dragging is covered on desktop.");
  test.setTimeout(120_000);
  await signIn(page, baseURL!);
  const title = `Drag ${Date.now().toString().slice(-6)}`;
  const name = new RegExp(title);

  await page.goto("/en/calendar?view=week&date=2030-01-09");
  await createEvent(page, title, "2030-01-09T09:00", "2030-01-09T10:00");
  const inWednesday = timeColumn(page, "2030-01-09").getByRole("button", { name });
  await expect(inWednesday).toBeVisible();

  // Move two days later and two hours later.
  const from = await center(inWednesday);
  const friday = await center(timeColumn(page, "2030-01-11"));
  await mouseDrag(page, { x: from.x, y: from.top + 8 }, { x: friday.x, y: from.top + 8 + 2 * HOUR_PX });
  await expect(page.getByText("Event time updated.")).toBeVisible();
  const inFriday = timeColumn(page, "2030-01-11").getByRole("button", { name });
  await expect(inFriday).toBeVisible();
  await expect(inWednesday).toHaveCount(0);

  await page.reload();
  await expectSchedule(page, inFriday, "2030-01-11T11:00", "2030-01-11T12:00");

  // Drag the bottom edge one hour down.
  const handle = await center(inFriday.locator("[data-resize-handle]"));
  await mouseDrag(page, handle, { x: handle.x, y: handle.y + HOUR_PX });
  await expect(inFriday).toContainText("1:00 PM");
  await expect(inFriday).not.toHaveAttribute("aria-busy");
  await expectSchedule(page, inFriday, "2030-01-11T11:00", "2030-01-11T13:00");

  // Escape cancels a drag without saving.
  const before = await center(inFriday);
  await page.mouse.move(before.x, before.top + 8);
  await page.mouse.down();
  await page.mouse.move(before.x, before.top + 8 + 3 * HOUR_PX, { steps: 8 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expectSchedule(page, inFriday, "2030-01-11T11:00", "2030-01-11T13:00");

  // Month view: drop on another day keeps the time and length.
  await page.goto("/en/calendar?view=month&date=2030-01-09");
  const chip = page.locator('[data-drop-day="2030-01-11"]').getByRole("button", { name });
  await mouseDrag(page, await center(chip), await center(page.locator('[data-drop-day="2030-01-15"]')));
  const moved = page.locator('[data-drop-day="2030-01-15"]').getByRole("button", { name });
  await expect(moved).toBeVisible();
  await expect(chip).toHaveCount(0);
  await expect(moved).not.toHaveAttribute("aria-busy");
  await page.reload();
  await expectSchedule(page, moved, "2030-01-15T11:00", "2030-01-15T13:00");

  await deleteEvent(page, moved);

  for (const view of ["day", "week", "month"]) {
    await page.goto(`/vi/calendar?view=${view}&date=2030-01-09`);
    await page.waitForLoadState("networkidle");
  }
});

test("touch: long press and drag moves an event in the day view", async ({ page, baseURL }) => {
  test.skip(test.info().project.name !== "mobile", "Touch dragging is covered on mobile.");
  test.setTimeout(120_000);
  await signIn(page, baseURL!);
  const title = `Touch ${Date.now().toString().slice(-6)}`;
  const name = new RegExp(title);

  await page.goto("/en/calendar?view=day&date=2030-02-06");
  await createEvent(page, title, "2030-02-06T09:00", "2030-02-06T10:00");
  const event = timeColumn(page, "2030-02-06").getByRole("button", { name });
  await expect(event).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const from = await center(event);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: from.x, y }],
    });
  const startY = from.top + 8;
  await touch("touchStart", startY);
  await page.waitForTimeout(500);
  for (let step = 1; step <= 10; step++) await touch("touchMove", startY + (HOUR_PX * step) / 10);
  await touch("touchEnd", startY + HOUR_PX);

  await expect(page.getByText("Event time updated.")).toBeVisible();
  await page.reload();
  await expectSchedule(page, event, "2030-02-06T10:00", "2030-02-06T11:00");
  await deleteEvent(page, event);
});
