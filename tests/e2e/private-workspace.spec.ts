import { readFile } from "node:fs/promises";
import { expect, test, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { defaultRetailerPreferences } from "@/config/retailers";
import { buildBudget } from "@/features/owner/model/accounting";
import type { Workspace } from "@/lib/database/tracking/store";

const ownerOrigin = "http://127.0.0.1:3103";
const fixture = process.env.RIGPILOT_OWNER_E2E_FIXTURE;

test("anonymous users see the public catalog and cannot access private records", async ({
  page,
  request,
}) => {
  for (const path of [
    "/builds",
    "/inventory",
    "/watchlist",
    "/purchases",
    "/notifications",
    "/workspace-data",
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "Private workspace" }),
    ).toBeVisible();
  }
  for (const view of ["", "?view=export", "?view=ready", "?view=history"]) {
    const result = await request.get("/api/private-workspace" + view);
    expect(result.status()).toBe(401);
    expect(result.headers()["cache-control"]).toBe("private, no-store");
  }
  expect(
    (
      await request.post("/api/private-workspace", {
        data: { op: "evaluate-alerts" },
      })
    ).status(),
  ).toBe(401);
  await page.goto("/catalog?source=optimizer");
  await expect(page.getByText("634 products", { exact: true })).toBeVisible();
  const part = page.getByRole("link", { name: /^Specifications for / }).first();
  await expect(part).toBeVisible();
  await part.click();
  await expect(
    page.getByRole("heading", { name: "Technical specifications" }),
  ).toBeVisible();
});

test("the owner plans, purchases and resumes a protected workstation", async ({
  browser,
}) => {
  test.skip(
    !fixture,
    "This scenario requires the isolated loopback owner fixture.",
  );
  test.setTimeout(120_000);
  const sessions = JSON.parse(await readFile(fixture!, "utf8")) as string[];
  const context = await browser.newContext({ baseURL: ownerOrigin });
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: sessions[0],
      url: ownerOrigin,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const page = await context.newPage();
  const unauthorized = await context.request.post("/api/private-workspace", {
    headers: { Origin: "https://other.example" },
    data: { op: "evaluate-alerts" },
  });
  expect(unauthorized.status()).toBe(403);
  const noProvider: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/owner/search"))
      noProvider.push(request.url());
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
  await page
    .getByRole("button", { name: "Generate builds", exact: true })
    .click();
  const result = page.locator(".optimizer-card").first();
  await expect(result.getByText("Budget unresolved")).toBeVisible({
    timeout: 20_000,
  });
  await result.getByRole("button", { name: "Save as build" }).click();
  await page.getByLabel("Build name").fill("Owner Ubuntu workstation");
  await page.getByRole("button", { name: "Save build", exact: true }).click();
  await expect(page.getByText("Build revision saved.")).toBeVisible();
  const workspace = async () =>
    (
      await context.request.get("/api/private-workspace")
    ).json() as Promise<Workspace>;
  const build = (await workspace()).builds.find(
    ({ data }) => data.name === "Owner Ubuntu workstation",
  )!;
  expect(build.data.settings.requirements).toMatchObject({
    budgetCents: 80000,
    operatingSystem: "linux",
    planning: { budgetCeilingExclusive: true },
  });
  const disk = build.data.draft.find(
    ({ part }) => part.kind === "storage",
  )!.part;
  const cpu = build.data.draft.find(({ part }) => part.kind === "cpu")!.part;
  await page.goto(`/catalog/${cpu.id}`);
  const enterPrice = async (amount: string, shipping: string) => {
    await page.getByRole("button", { name: "Enter price manually" }).click();
    await page.getByLabel("Retailer", { exact: true }).fill("Newegg");
    await page.getByLabel("Price per item (USD)").fill(amount);
    await page.getByLabel("Shipping per item (USD)").fill(shipping);
    await page
      .getByRole("combobox", { name: "Condition", exact: true })
      .selectOption("new");
    await page
      .getByRole("combobox", { name: "Availability", exact: true })
      .selectOption("in-stock");
    await page
      .getByRole("combobox", { name: "Marketplace seller", exact: true })
      .selectOption("no");
    await page.getByLabel("Home delivery", { exact: true }).check();
    await page.getByRole("button", { name: "Save manual offer" }).click();
    await expect(
      page.getByText("User-entered · unverified", { exact: true }),
    ).toBeVisible();
  };
  await enterPrice("129.99", "5");
  await page.getByRole("link", { name: "Watch price", exact: true }).click();
  await page.getByLabel("Target item price USD").fill("150");
  await page
    .getByRole("checkbox", { name: "Owner Ubuntu workstation" })
    .check();
  await page.getByRole("button", { name: "Save watch" }).click();
  await expect(page.getByText("Watchlist saved.")).toBeVisible();
  await page.goto("/catalog/category/processors");
  const other = page.getByRole("link", { name: /^Specifications for / });
  const links = await other.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("href")),
  );
  const second = links.find((path) => path && path !== `/catalog/${cpu.id}`);
  if (!second) throw new Error("Expected a second catalog processor.");
  await page.goto(second);
  await enterPrice("149.99", "0");
  await page.goto(
    `/catalog/compare?parts=${cpu.id},${second.split("/").at(-1)}`,
  );
  const delivered = page.getByRole("row").filter({
    has: page.getByRole("rowheader", {
      name: "Known delivered price before tax",
    }),
  });
  await expect(delivered.getByRole("cell")).toHaveText(["$134.99", "$149.99"]);
  await page.goto(`/inventory?part=${disk.id}`);
  await page.getByLabel("Original unit price in USD").fill("65");
  await page.getByRole("button", { name: "Save inventory item" }).click();
  await expect(page.getByText("Inventory saved.")).toBeVisible();
  await page.getByText("Assign or release units").click();
  await page.getByLabel("Saved build").selectOption(build.id);
  await page.getByRole("button", { name: "Confirm assignment" }).click();
  await expect(page.getByText("Build allocation updated.")).toBeVisible();

  await page.goto("/builds");
  await page.getByRole("button", { name: "Optimize with inventory" }).click();
  await page
    .getByRole("button", { name: "Generate builds", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Search results" }),
  ).toBeVisible({ timeout: 20_000 });
  const purchaseDetails = page
    .locator(".optimizer-card details")
    .filter({
      has: page.getByText("Pricing, shipping and owned parts", { exact: true }),
    })
    .first();
  await purchaseDetails.getByText("Pricing, shipping and owned parts").click();
  await expect(purchaseDetails.getByText(/1 owned/).first()).toBeVisible();

  const post = (data: unknown) =>
    context.request.post("/api/private-workspace", {
      data,
      headers: { Origin: ownerOrigin },
    });
  const parts = build.data.draft.filter(({ part }) =>
    ["gpu", "memory", "motherboard"].includes(part.kind),
  );
  for (const { part } of parts) {
    const response = await post({
      op: "save-watch",
      id: randomUUID(),
      data: {
        component: part,
        buildIds: [build.id],
        targetCents: 15000,
        policy: defaultRetailerPreferences,
      },
    });
    expect(response.status()).toBe(200);
  }
  const price = (observedAt: string, itemCents: number) => ({
    component: cpu,
    retailerId: "newegg",
    condition: "new",
    currency: "USD",
    itemCents,
    shippingCents: 500,
    observedAt,
    shipping: "paid",
    availability: "in-stock",
    marketplace: false,
    source: "owner",
    verification: "owner-checked",
  });
  const now = Date.now();
  for (const [days, cents] of [
    [10, 16999],
    [5, 14999],
    [0, 12999],
  ]) {
    expect(
      (
        await post({
          op: "observe",
          id: randomUUID(),
          data: price(new Date(now - days * 86400000).toISOString(), cents),
        })
      ).status(),
    ).toBe(200);
  }
  await page.goto("/watchlist");
  const cpuWatch = page.locator(".feature-card").filter({
    has: page.getByRole("heading", { name: cpu.name, exact: true }),
  });
  await expect(
    cpuWatch.getByText("Meets target", { exact: false }),
  ).toBeVisible();
  await cpuWatch.getByText("Price history", { exact: true }).click();
  await expect(cpuWatch.getByText(/3 observations/)).toBeVisible();
  await expect(cpuWatch.locator(".recharts-scatter-symbol")).toHaveCount(3);
  await page.goto(`/catalog/${cpu.id}`);
  await page.getByText("Owner price observations", { exact: true }).click();
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: /\$129\.99.*Shipping \$5\.00/ }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Record purchase", exact: true })
    .click();
  await page.getByLabel("Associated build").selectOption(build.id);
  await page.getByLabel("Retailer", { exact: true }).fill("newegg");
  await page.getByLabel("Unit product price USD").fill("129.99");
  await page.getByLabel("Total shipping USD").fill("0");
  await page.getByLabel("Total tax USD").fill("10");
  await page
    .getByRole("button", { name: "Save purchase", exact: true })
    .click();
  await expect(page.getByText("Purchase recorded.")).toBeVisible();
  await page.getByLabel("Next status").selectOption("delivered");
  await page.getByRole("button", { name: "Update purchase status" }).click();
  await page
    .getByRole("button", { name: "Add delivered units to inventory" })
    .click();
  await expect(
    page.getByRole("button", { name: "Already added to inventory" }),
  ).toBeDisabled();
  const purchase = (await workspace()).purchases.find(
    ({ data }) => data.buildId === build.id,
  )!;
  const duplicate = await post({ op: "intake", id: purchase.id });
  expect(duplicate.ok()).toBe(true);
  expect(
    (await workspace()).inventory.filter(
      ({ purchaseId }) => purchaseId === purchase.id,
    ),
  ).toHaveLength(1);
  expect(noProvider).toEqual([]);

  const putAway = await browser.newContext({
    ...devices["Pixel 7"],
    baseURL: ownerOrigin,
  });
  await putAway.addCookies([
    {
      name: "better-auth.session_token",
      value: sessions[1],
      url: ownerOrigin,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const phone = await putAway.newPage();
  await phone.goto("/builds");
  await expect(
    phone.getByRole("heading", { name: "Owner Ubuntu workstation" }),
  ).toBeVisible();
  await expect(phone.getByText("$660.01")).toBeVisible();
  await phone.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(phone.locator("html")).toHaveAttribute("data-theme", "light");
  await phone.getByRole("button", { name: "Resume in Manual Builder" }).click();
  await expect(phone).toHaveURL(/\/builder\/manual$/, { timeout: 15_000 });
  await expect(
    phone.getByRole("button", { name: `Unlock ${cpu.name}` }),
  ).toBeDisabled();
  await phone.getByRole("link", { name: "Shopping Plan", exact: true }).click();
  await expect(
    phone.getByRole("heading", { name: "Shopping Plan", exact: true }),
  ).toBeVisible();
  await expect(phone.getByText("$660.01", { exact: true })).toBeVisible();
  const memory = build.data.draft.find(
    ({ part }) => part.kind === "memory",
  )!.part;
  const buyingRow = phone.getByRole("article", {
    name: memory.name,
    exact: true,
  });
  await buyingRow
    .getByText("Checked price and purchase target", { exact: true })
    .click();
  const target = buyingRow.getByRole("form", {
    name: `Purchase target for ${memory.name}`,
  });
  await target
    .getByLabel("Target item price (USD)", { exact: true })
    .fill("100");
  await target
    .getByLabel("Maximum item price (USD)", { exact: true })
    .fill("130");
  await target.getByLabel(/Maximum delivered price/).fill("145");
  await target.getByLabel("Waiting is acceptable").check();
  await target.getByRole("button", { name: "Save purchase target" }).click();
  await expect(
    buyingRow.getByText("Watching price", { exact: true }),
  ).toBeVisible();
  await buyingRow.getByRole("button", { name: "Enter price manually" }).click();
  const checked = buyingRow.getByRole("form", {
    name: `Manual price for ${memory.name}`,
  });
  await checked.getByLabel("Retailer", { exact: true }).fill("Newegg");
  await checked.getByLabel("Seller", { exact: true }).fill("Newegg");
  await checked.getByLabel("Price per item (USD)").fill("99");
  await checked.getByLabel("Tax per item (USD)").fill("7.92");
  await checked.getByLabel("Shipping per item (USD)").fill("0");
  await checked.getByLabel("Checked quantity").fill("2");
  await checked.getByLabel("Delivery ZIP code").fill("60601");
  await checked
    .getByRole("combobox", { name: "Condition", exact: true })
    .selectOption("new");
  await checked
    .getByRole("combobox", { name: "Availability", exact: true })
    .selectOption("in-stock");
  await checked
    .getByRole("combobox", { name: "Marketplace seller", exact: true })
    .selectOption("no");
  await checked.getByLabel("Home delivery", { exact: true }).check();
  await checked.getByLabel(/Checkout showed free home delivery/).check();
  await checked.getByLabel(/I checked the exact model/).check();
  await checked.getByRole("button", { name: "Save manual offer" }).click();
  await expect(buyingRow.getByText("User-entered · unverified")).toBeVisible();
  await buyingRow
    .getByRole("button", { name: "Save owner price to history" })
    .click();
  await expect(buyingRow.getByText("Latest saved observation")).toBeVisible();
  const buying = phone.locator("#buying-plan");
  await buying
    .getByText("Record a checked bundle or combined order", { exact: true })
    .click();
  await buying.getByLabel("Offer name").fill("Synthetic workstation bundle");
  await buying.getByLabel("Exact seller").fill("Newegg");
  await buying
    .getByRole("combobox", { name: "Retailer", exact: true })
    .selectOption("newegg");
  await buying
    .getByRole("combobox", { name: "Availability", exact: true })
    .selectOption("in-stock");
  await buying.getByLabel("Checked ZIP").fill("60601");
  await buying.getByLabel("Checked home delivery").check();
  await buying
    .getByLabel("Expires on")
    .fill(new Date(Date.now() + 172_800_000).toISOString().slice(0, 10));
  for (const { part, quantity } of build.data.draft.filter(({ part }) =>
    ["motherboard", "memory"].includes(part.kind),
  ))
    await buying
      .getByLabel(`Included quantity for ${part.name}`)
      .fill(String(quantity));
  await buying.getByLabel("Bundle price (USD)").fill("189.99");
  await buying.getByLabel("Order shipping (USD)").fill("0");
  await buying.getByRole("button", { name: "Save checked offer" }).click();
  await expect(
    buying.getByRole("button", { name: "Remove Synthetic workstation bundle" }),
  ).toBeVisible();
  await expect(
    phone.getByRole("region", { name: "Purchase alternatives" }),
  ).toBeVisible();
  expect(
    await phone.evaluate(() =>
      localStorage.getItem("rigpilot-manual-build-v1"),
    ),
  ).toBeNull();
  await putAway.close();
  const beforeAccessory = buildBudget(build, await workspace());
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Add hardware" }).click();
  await page.locator('select[name="part"]').selectOption("wacom-one-14-dtc141");
  await page.getByRole("button", { name: "Save inventory item" }).click();
  await expect(page.getByText("Inventory saved.")).toBeVisible();
  const pen = page.locator(".feature-card").filter({
    has: page.getByRole("heading", { name: "Wacom One 14", exact: true }),
  });
  await pen.getByText("Assign or release units").click();
  await pen.getByLabel("Saved build").selectOption(build.id);
  await pen.getByRole("button", { name: "Confirm assignment" }).click();
  await expect(page.getByText("Build allocation updated.")).toBeVisible();
  const withAccessory = buildBudget(build, await workspace());
  expect(withAccessory.spentCents).toBe(beforeAccessory.spentCents);
  expect(withAccessory.unpriced).toBe(beforeAccessory.unpriced - 1);
  await context.close();
});
