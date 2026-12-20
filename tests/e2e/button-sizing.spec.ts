import { expect, test } from "@playwright/test";
import { signIn, skipWithoutLocalAccount } from "./support/auth";

skipWithoutLocalAccount();

const buttonHeight = "32px";

test("calendar navigation and responsive Quick Add use their intended sizes", async ({ page, baseURL, isMobile }) => {
  await signIn(page, baseURL!);
  await page.goto("/vi/calendar?view=month&date=2027-01-09");

  const newEvent = page.getByRole("button", { name: "Sự kiện mới", exact: true });
  await expect(newEvent).toHaveCSS("height", buttonHeight);
  for (const name of ["Trước", "Hôm nay", "Sau"]) {
    const control = page.getByRole("link", { name, exact: true });
    await expect(control).toHaveCSS("height", buttonHeight);
    if (name !== "Hôm nay") await expect(control).toHaveCSS("width", buttonHeight);
  }

  const topbar = page.getByRole("banner");
  const quickAdd = page.getByRole("button", { name: "Th\u00eam nhanh", exact: true });
  await expect(quickAdd).toHaveCount(1);
  await expect(quickAdd).toHaveCSS("height", isMobile ? "56px" : buttonHeight);
  if (isMobile) {
    await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Th\u00eam nhanh" })).toBeVisible();
    await expect(quickAdd).toHaveCSS("width", "56px");
  } else {
    await expect(topbar.getByRole("button", { name: "Th\u00eam nhanh", exact: true })).toBeVisible();
    await expect(quickAdd.getByText("Th\u00eam nhanh")).toBeVisible();
  }
  for (const name of ["Thông báo", "Ngôn ngữ", "Giao diện", "Hồ sơ"]) {
    const control = topbar.getByRole("button", { name, exact: true });
    await expect(control).toHaveCSS("height", buttonHeight);
    await expect(control).toHaveCSS("width", buttonHeight);
  }

  await quickAdd.click();
  await expect(page.getByRole("dialog", { name: "Thêm nhanh" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(quickAdd).toBeFocused();
  await page.getByRole("link", { name: "Sau", exact: true }).click();
  await expect(page).toHaveURL(/date=2027-02-09/);
  const today = page.getByRole("link", { name: "Hôm nay", exact: true });
  const todayHref = await today.getAttribute("href");
  if (!todayHref) throw new Error("Today link is missing its destination");
  await today.click();
  await expect(page).toHaveURL(new URL(todayHref, page.url()).href);
});

test("tablet navigation keeps the content full-width until the desktop breakpoint", async ({ page, baseURL }) => {
  await signIn(page, baseURL!);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/en");
  const bottomNav = page.getByRole("navigation", { name: "Primary" });
  await expect(bottomNav.getByRole("button", { name: "Quick add" })).toBeVisible();
  await expect(page.getByRole("complementary")).toBeHidden();

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(bottomNav).toBeHidden();
  await expect(page.getByRole("complementary")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("button", { name: "Quick add" })).toBeVisible();
});

test("week view scrolls within the calendar on a narrow screen", async ({ page, baseURL }) => {
  await signIn(page, baseURL!);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/en/calendar?view=week");
  const week = page.getByRole("region", { name: "Week", exact: true });
  await expect(week).toBeVisible();
  await expect.poll(() => week.evaluate((grid) => grid.scrollWidth > grid.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("overview week links open the corresponding calendar day", async ({ page, baseURL }) => {
  await signIn(page, baseURL!);
  await page.goto("/en");
  const strip = page.getByRole("navigation", { name: "Calendar", exact: true });
  await expect(strip.getByRole("link")).toHaveCount(7);
  const today = strip.locator('[aria-current="date"]');
  await expect(today).toHaveAttribute("href", /\/calendar\?view=day&date=\d{4}-\d{2}-\d{2}$/);
  const target = await today.getAttribute("href");
  if (!target) throw new Error("Today link is missing its destination");
  await today.click();
  await expect(page).toHaveURL(new URL(target, page.url()).href);
});

test("page actions and inline filters use a consistent height within each group", async ({
  page,
  baseURL,
  isMobile,
}) => {
  await signIn(page, baseURL!);
  await page.goto("/vi/transactions");
  for (const name of ["Danh mục", "Giao dịch mới", "Chuyển tiền"]) {
    await expect(page.getByRole("button", { name, exact: true })).toHaveCSS("height", buttonHeight);
  }
  await expect(page.getByRole("link", { name: "Xuất CSV", exact: true })).toHaveCSS("height", buttonHeight);
  await page.getByRole("button", { name: "Danh mục", exact: true }).click();
  await expect(page.getByRole("button", { name: "Danh mục mới", exact: true })).toHaveCSS("height", buttonHeight);

  await page.goto("/vi/wallets");
  await expect(page.getByRole("link", { name: "Hiện ví đã lưu trữ", exact: true })).toHaveCSS("height", buttonHeight);
  await expect(page.getByRole("button", { name: "Ví mới", exact: true })).toHaveCSS("height", buttonHeight);

  await page.goto("/vi/tasks");
  const filterForm = page.getByRole("button", { name: "Lọc", exact: true });
  const taskFilterHeight = isMobile ? "40px" : "36px";
  await expect(filterForm).toHaveCSS("height", taskFilterHeight);
  await expect(page.getByRole("textbox", { name: "Tìm kiếm" })).toHaveCSS("height", taskFilterHeight);
  for (const select of await page.getByRole("combobox").all()) {
    await expect(select).toHaveCSS("height", taskFilterHeight);
  }

  await page.goto("/vi/insights");
  await page.getByRole("button", { name: "Tùy chọn", exact: true }).click();
  for (const label of ["Từ", "Đến"]) {
    await expect(page.getByLabel(label, { exact: true })).toHaveCSS("height", buttonHeight);
  }
  await expect(page.getByRole("button", { name: "Lọc", exact: true })).toHaveCSS("height", buttonHeight);
});
