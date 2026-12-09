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

async function holdCalendarAction(page: Page, fail = false) {
  const intercepted = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let held = false;
  await page.route(
    (url) => url.pathname === "/en/calendar",
    async (route) => {
      if (held || route.request().method() !== "POST" || !route.request().headers()["next-action"]) {
        return route.fallback();
      }
      held = true;
      intercepted.resolve();
      await release.promise;
      if (fail) await route.abort();
      else await route.continue();
    },
  );
  return { intercepted: intercepted.promise, release: release.resolve };
}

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

test("short adjacent events can be resized and closing the editor restores keyboard focus", async ({
  page,
  baseURL,
}) => {
  test.skip(test.info().project.name !== "desktop", "Mouse and keyboard interaction is covered on desktop.");
  await signIn(page, baseURL!);
  const day = "2030-01-23";
  const suffix = Date.now();
  const firstTitle = `First short ${suffix}`;
  const secondTitle = `Second short ${suffix}`;
  await page.goto(`/en/calendar?view=day&date=${day}`);
  await createEvent(page, firstTitle, `${day}T09:00`, `${day}T09:15`);
  await createEvent(page, secondTitle, `${day}T09:15`, `${day}T09:30`);
  const first = timeColumn(page, day).getByRole("button", { name: new RegExp(firstTitle) });
  const second = timeColumn(page, day).getByRole("button", { name: new RegExp(secondTitle) });

  const handle = first.locator("[data-resize-handle]");
  const from = await center(handle);
  await mouseDrag(page, from, { x: from.x, y: from.y + HOUR_PX / 2 });
  await expect(page.getByText("Event time updated.")).toBeVisible();
  await expectSchedule(page, first, `${day}T09:00`, `${day}T09:45`);
  await expectSchedule(page, second, `${day}T09:15`, `${day}T09:30`);

  await first.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(first).toBeFocused();
  await deleteEvent(page, first);
  await deleteEvent(page, second);
});

test("a pending reschedule cannot open an editor initialized from optimistic times", async ({ page, baseURL }) => {
  test.skip(test.info().project.name !== "desktop", "Mouse dragging is covered on desktop.");
  await signIn(page, baseURL!);
  const day = "2030-01-24";
  const title = `Pending move ${Date.now()}`;
  await page.goto(`/en/calendar?view=day&date=${day}`);
  await createEvent(page, title, `${day}T09:00`, `${day}T10:00`);
  const event = timeColumn(page, day).getByRole("button", { name: new RegExp(title) });
  const action = await holdCalendarAction(page, true);

  try {
    const from = await center(event);
    await mouseDrag(page, { x: from.x, y: from.top + 8 }, { x: from.x, y: from.top + 8 + HOUR_PX });
    await action.intercepted;
    await expect(event).toHaveAttribute("aria-busy", "true");
    await event.click();
    await expect(page.getByRole("dialog")).toBeHidden();
  } finally {
    action.release();
  }
  await expect(event).not.toHaveAttribute("aria-busy");
  await expectSchedule(page, event, `${day}T09:00`, `${day}T10:00`);
  await deleteEvent(page, event);
});

test("a pending deletion cannot close a different editor session", async ({ page, baseURL }) => {
  test.skip(test.info().project.name !== "desktop", "Dialog focus and keyboard interaction is covered on desktop.");
  await signIn(page, baseURL!);
  const day = "2030-01-25";
  const suffix = Date.now();
  const firstTitle = `Delete pending ${suffix}`;
  const secondTitle = `Keep editing ${suffix}`;
  await page.goto(`/en/calendar?view=day&date=${day}`);
  await createEvent(page, firstTitle, `${day}T09:00`, `${day}T10:00`);
  await createEvent(page, secondTitle, `${day}T10:00`, `${day}T11:00`);
  const first = timeColumn(page, day).getByRole("button", { name: new RegExp(firstTitle) });
  const second = timeColumn(page, day).getByRole("button", { name: new RegExp(secondTitle) });
  const action = await holdCalendarAction(page);

  const dialog = page.getByRole("dialog");
  const alert = page.getByRole("alertdialog");
  const title = dialog.getByLabel("Title", { exact: true });
  try {
    await first.click();
    await dialog.getByRole("button", { name: "Delete" }).click();
    await alert.getByRole("button", { name: "Delete" }).click();
    await action.intercepted;
    await expect(alert.getByRole("button", { name: "Loading…" })).toBeDisabled();
    await alert.getByRole("button", { name: "Cancel" }).click();
    await expect(alert).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await second.click();
    await title.fill("Unsaved title");
  } finally {
    action.release();
  }
  await expect(page.getByText("Deleted", { exact: true })).toBeVisible();
  await expect(dialog).toBeVisible();
  await expect(title).toHaveValue("Unsaved title");
  await page.keyboard.press("Escape");
  await expect(first).toHaveCount(0);
  await deleteEvent(page, second);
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
