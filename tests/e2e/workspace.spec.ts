import { expect, test } from "@playwright/test";

test("dashboard is labeled as demo and all navigation destinations render", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Demo mode", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Budget overview" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Compatibility status" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "API usage" })).toBeVisible();
  const destinations = [
    "AI Builder",
    "Manual Builder",
    "Hardware Catalog",
    "Deal Finder",
    "Build Comparison",
    "Compatibility Checker",
    "My Hardware",
    "Price Watchlist",
    "Purchase Tracker",
    "Settings",
  ];
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  for (const name of destinations) {
    await navigation.getByRole("link", { name, exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 1, name, exact: true }),
    ).toBeVisible();
  }
});

test("theme, workspace search, and mobile navigation work", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Deal Finder" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Deal Finder" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Search workspace" }).click();
  await page.getByRole("textbox", { name: "Find a page" }).fill("purchase");
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Purchase Tracker" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Purchase Tracker" }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("saved free delivery preferences exclude unknown and paid shipping", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.getByLabel("Require free home delivery").check();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toContainText("saved in this browser");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Deal Finder" })
    .click();
  await expect(page.getByText("Sample 2 TB NVMe SSD")).toBeVisible();
  await expect(page.getByText("Sample 16 GB graphics card")).toHaveCount(0);
  await expect(page.getByText("Sample 32 GB DDR5 kit")).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Sample offers (1)" }),
  ).toBeVisible();
});

test("health is available and provider routes are absent", async ({
  request,
}) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBe(true);
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
  expect((await request.post("/api/ai")).status()).toBe(404);
  expect((await request.get("/api/retailers")).status()).toBe(404);
});
