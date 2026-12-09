import { expect, test } from "@playwright/test";
import { signIn, skipWithoutLocalAccount } from "./support/auth";

skipWithoutLocalAccount();

const buttonHeight = "32px";

test("calendar navigation and Quick Add match standard action sizes", async ({ page, baseURL, isMobile }) => {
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
  const quickAdd = topbar.getByRole("button", { name: "Thêm nhanh", exact: true });
  await expect(quickAdd).toHaveCSS("height", buttonHeight);
  if (isMobile) await expect(quickAdd).toHaveCSS("width", buttonHeight);
  else await expect(quickAdd.getByText("Thêm nhanh")).toBeVisible();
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
