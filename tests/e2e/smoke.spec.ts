import { expect, test } from "@playwright/test";

// Unauthenticated smoke tests that need only the app and Supabase env placeholders.
test("redirects the root to the default locale", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/vi\/login/);
});

test("login page renders in Vietnamese and English", async ({ page }) => {
  await page.goto("/vi/login");
  await expect(page.getByText("DailyPilot", { exact: true })).toHaveCSS("text-transform", "none");
  await expect(page.getByRole("heading", { name: "Đăng nhập DailyPilot" })).toBeVisible();
  await page.goto("/en/login");
  await expect(page.getByRole("heading", { name: "Sign in to DailyPilot" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});

test("login theme and language controls preserve the sign-in destination", async ({ page }) => {
  await page.goto("/en/login?next=%2Fen%2Fwallets&error=auth");
  const theme = page.getByRole("button", { name: "Theme", exact: true });
  const language = page.getByRole("button", { name: "Language", exact: true });
  await expect(theme).toHaveCSS("height", "44px");
  await expect(language).toHaveCSS("height", "44px");
  await theme.press("Enter");
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await theme.press("Enter");
  await expect(page.getByRole("menuitemradio", { name: "Dark", checked: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(theme).toBeFocused();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Ti\u1ebfng Vi\u1ec7t" }).click();
  await expect(page).toHaveURL(/\/vi\/login\?/);
  const { searchParams } = new URL(page.url());
  expect(searchParams.get("next")).toBe("/en/wallets");
  expect(searchParams.get("error")).toBe("auth");
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("sign-in menus remain keyboard-visible with reduced motion on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/vi/login");
  const theme = page.getByRole("button", { name: "Giao di\u1ec7n", exact: true });

  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(theme).toBeFocused();
  await expect(theme).not.toHaveCSS("box-shadow", "none");
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu).toHaveCSS("animation-name", "none");
  const bounds = await menu.boundingBox();
  expect(bounds?.x).toBeGreaterThanOrEqual(0);
  expect(bounds && bounds.x + bounds.width).toBeLessThanOrEqual(320);
  await page.keyboard.press("Escape");
  await expect(theme).toBeFocused();
});

test("protected routes redirect to login and keep the destination", async ({ page }) => {
  await page.goto("/en/wallets");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fwallets/);
  await page.goto("/en/debts");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fdebts/);
});

test("exposes an installable manifest", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
});

test("API requires authentication and never caches", async ({ request }) => {
  const response = await request.get("/api/v1/export");
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("sign-out rejects cross-origin requests", async ({ request }) => {
  const response = await request.post("/auth/signout", {
    headers: { origin: "https://evil.example" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(403);
});
