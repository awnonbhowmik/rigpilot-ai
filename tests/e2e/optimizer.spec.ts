import { expect, test, devices } from "@playwright/test";

test("generates unpriced builds from the reviewed Ubuntu brief and compares the results", async ({
  page,
}) => {
  const providerCalls: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/owner\/(search|ai\/interpret)/.test(request.url()))
      providerCalls.push(request.url());
  });
  await page.goto("/builder");
  await page.getByRole("button", { name: "Use workstation example" }).click();
  await page.getByRole("button", { name: "Interpret Requirements" }).click();
  await page
    .getByLabel("I reviewed the brief and any remaining uncertainties")
    .check();
  await page.getByRole("button", { name: "Apply to Build" }).click();
  await page
    .getByRole("link", { name: "Generate builds", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Build Optimizer" }),
  ).toBeVisible();
  await expect(page.getByText("131 candidates", { exact: true })).toBeVisible();
  await expect(page.getByText("Under $800.00", { exact: true })).toBeVisible();
  await expect(
    page.getByText("4 regular · 1 peripheral devices"),
  ).toBeVisible();
  const shortlist = page.waitForResponse(
    (response) =>
      response.url().includes("/api/catalog/candidates?") && response.ok(),
  );
  await page
    .getByRole("button", { name: "Generate builds", exact: true })
    .click();
  const response = await shortlist;
  expect(new URL(response.url()).searchParams.get("cuda")).toBe("true");
  const { items } = (await response.json()) as {
    items: { kind: string; cuda?: boolean; gpuManufacturer?: string }[];
  };
  expect(items.length).toBeLessThanOrEqual(128);
  const gpus = items.filter(({ kind }) => kind === "gpu");
  expect(gpus[0]?.gpuManufacturer).toBe("NVIDIA");
  expect(gpus.every(({ cuda }) => cuda !== false)).toBe(true);
  await expect(
    page.getByRole("heading", { name: "Search results" }),
  ).toBeVisible({ timeout: 15_000 });
  const candidates = page.locator(".optimizer-card");
  await expect(
    candidates.first().getByText("Budget unresolved", { exact: true }),
  ).toBeVisible();
  await candidates
    .nth(0)
    .getByRole("button", { name: "Select for comparison" })
    .click();
  await candidates
    .nth(1)
    .getByRole("button", { name: "Select for comparison" })
    .click();
  await page.getByRole("link", { name: "Compare 2 selected builds" }).click();
  const table = page.getByRole("table", { name: "Selected configurations" });
  await expect(table.getByRole("columnheader")).toHaveCount(3);
  await expect(
    table.getByRole("rowheader", { name: "Documented active displays" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to optimizer" }).click();
  await candidates
    .first()
    .getByRole("button", { name: "Review and apply" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Review Manual Builder changes" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Confirm and apply configuration" })
    .click();
  const applied = page
    .getByRole("status")
    .filter({ hasText: "Configuration applied to the Manual Builder." });
  await expect(applied).toBeVisible();
  await applied.getByRole("link", { name: "Open Manual Builder" }).click();
  await expect(
    page.getByRole("heading", { name: "Optimizer purchase estimate" }),
  ).toBeVisible();
  await expect(
    page.getByText("Some required purchases are unpriced.", { exact: true }),
  ).toBeVisible();
  expect(providerCalls).toEqual([]);
});

test("the mobile worker runs fixture comparisons in both theme settings", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    colorScheme: "dark",
    baseURL,
  });
  const page = await context.newPage();
  await page.goto("/optimizer");
  await page.getByRole("button", { name: "Generate fictional builds" }).click();
  const cards = page.locator(".optimizer-card");
  await expect(
    cards.first().getByText("Fictional demonstration", { exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("button", { name: "Review and apply" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Owner search plan" }),
  ).toHaveCount(0);
  await cards
    .first()
    .getByRole("button", { name: "Select for comparison" })
    .click();
  await page.getByRole("link", { name: "Compare 1 selected build" }).click();
  const comparison = page.getByRole("region", {
    name: "Scrollable build comparison",
  });
  await expect(comparison).toBeVisible();
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(comparison.getByRole("table")).toBeVisible();
  const layout = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(layout.content).toBeLessThanOrEqual(layout.width);
  await context.close();
});

test("anonymous optimizer users cannot invoke owner discovery or read saved offers", async ({
  request,
}) => {
  expect((await request.get("/api/owner/offers")).status()).toBe(401);
  expect(
    (
      await request.post("/api/owner/search", {
        data: { componentId: "opendb-34711b7b-a952-4b0d-a251-3774b3406e3d" },
      })
    ).status(),
  ).toBe(401);
});
