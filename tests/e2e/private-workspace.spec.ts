import { readFile } from "node:fs/promises";
import { expect, test, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { defaultRetailerPreferences } from "@/config/retailers";
import type { Workspace } from "@/lib/tracking/store";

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
  await page.goto("/catalog");
  await page.getByRole("link", { name: "Optimizer pool" }).click();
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
  await page
    .locator(".optimizer-card")
    .first()
    .getByText("Pricing, shipping and owned parts")
    .click();
  await expect(
    page
      .locator(".optimizer-card")
      .first()
      .getByText(/1 owned/)
      .first(),
  ).toBeVisible();

  const post = (data: unknown) =>
    context.request.post("/api/private-workspace", {
      data,
      headers: { Origin: ownerOrigin },
    });
  const parts = build.data.draft.filter(({ part }) =>
    ["cpu", "gpu", "memory", "motherboard"].includes(part.kind),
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
  await page.goto(`/purchases?part=${cpu.id}`);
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
  await expect(
    phone.getByRole("button", { name: `Unlock ${cpu.name}` }),
  ).toBeVisible();
  expect(
    await phone.evaluate(() =>
      localStorage.getItem("rigpilot-manual-build-v1"),
    ),
  ).toBeNull();
  await putAway.close();
  await context.close();
});
