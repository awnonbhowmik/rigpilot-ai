import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("explores a CC0 rendering cohort and projects electricity without credentials", async ({
  page,
  request,
}) => {
  await page.goto("/benchmarks");
  await expect(
    page.getByRole("heading", { name: "Benchmark Explorer" }),
  ).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Benchmark evidence" }),
  ).toBeVisible();
  await page.getByLabel("Search CPU or GPU").fill("RTX 5070");
  await expect(
    page.getByRole("rowheader", { name: /RTX 5070/ }).first(),
  ).toBeVisible();
  const cohort = page.getByLabel("Comparable benchmark");
  await cohort.selectOption({ index: 1 });
  await expect(
    page.getByRole("list", { name: "Comparison chart with numeric values" }),
  ).toBeVisible();
  await page.goto("/ownership");
  const existing = page
    .locator(".feature-card")
    .filter({ has: page.getByRole("heading", { name: "Existing system" }) });
  await existing.getByLabel("Electricity price (cents/kWh)").fill("20");
  await existing.getByText("development", { exact: true }).click();
  await existing.getByLabel("development active-day hours").fill("10");
  await existing.getByLabel("development watts or lower watts").fill("200");
  const compare = page.getByRole("table", {
    name: "Recorded assumptions and forecast",
  });
  await expect(
    compare.getByRole("row").filter({ hasText: "Annual energy (kWh)" }),
  ).toContainText("730");
  await expect(
    compare.getByRole("row").filter({ hasText: "Annual electricity" }),
  ).toContainText("$146.00");
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(compare).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.goto("/systems");
  await expect(
    page.getByRole("heading", { name: "Private workspace" }),
  ).toBeVisible();
  expect((await request.get("/api/performance-owner")).status()).toBe(401);
  expect(
    (
      await request.post("/api/performance-owner", {
        data: { op: "save-benchmarks" },
      })
    ).status(),
  ).toBe(401);
});

test("a signed-in owner can describe a laptop and compare a provisional workstation without inventing speedups", async ({
  browser,
}) => {
  const fixture = process.env.RIGPILOT_OWNER_E2E_FIXTURE;
  test.skip(!fixture, "This test uses two loopback owner fixture sessions.");
  test.setTimeout(120_000);
  const origin = "http://127.0.0.1:3103";
  // Compile and verify the worker against fictional inputs before starting the owner workflow.
  const demo = await browser.newPage({ baseURL: origin });
  try {
    await demo.goto("/optimizer", { waitUntil: "networkidle" });
    await demo
      .getByRole("button", { name: "Generate fictional builds" })
      .click();
    await expect(
      demo.getByRole("heading", { name: "Search results" }),
    ).toBeVisible({ timeout: 25_000 });
  } finally {
    await demo.close();
  }
  const [first, second] = JSON.parse(
    await readFile(fixture!, "utf8"),
  ) as string[];
  const context = await browser.newContext({ baseURL: origin });
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: first,
      url: origin,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const page = await context.newPage();
  const baselineName = `Fixture Acer workstation baseline ${Date.now()}`;
  await page.goto("/systems");
  await page.getByRole("button", { name: "Add existing system" }).click();
  await page.getByLabel("System name").fill(baselineName);
  await page.getByLabel("Device type").selectOption("laptop");
  await page.getByLabel("Manufacturer", { exact: true }).fill("Acer");
  await page.getByLabel("System model").fill("Predator Helios 300 PH315-53");
  await page.getByLabel("CPU model").fill("Core i7-10750H");
  await page.getByLabel("CPU platform").selectOption("mobile");
  await page.getByLabel("GPU model").fill("GeForce RTX 2060 Mobile");
  await page.getByLabel("GPU platform").selectOption("mobile");
  await page.getByLabel("RAM (GiB)").fill("64");
  await page.getByLabel("Storage (GB)").fill("1000");
  await page
    .getByRole("combobox", { name: "Operating system", exact: true })
    .selectOption("linux");
  await page.getByLabel("Operating system version").fill("Ubuntu 24.04");
  await page.getByRole("button", { name: "Save system profile" }).click();
  await expect(page.getByText("System profile saved.")).toBeVisible();
  await expect(
    page
      .locator(".feature-card")
      .filter({ has: page.getByRole("heading", { name: baselineName }) })
      .getByText("GeForce RTX 2060 Mobile · Power limit unknown"),
  ).toBeVisible();
  const other = await browser.newContext({ baseURL: origin });
  await other.addCookies([
    {
      name: "better-auth.session_token",
      value: second,
      url: origin,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const read = await other.request.get("/api/performance-owner");
  expect(read.status()).toBe(200);
  const systems = (await read.json()).systems as {
    id: string;
    data: { name: string };
  }[];
  const id = systems.find(({ data }) => data.name === baselineName)!.id;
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
  await expect(
    page.getByRole("heading", { name: "Search results" }),
  ).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Budget unresolved").first()).toBeVisible();
  await page
    .getByRole("link", { name: "Upgrade Advisor", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Existing computer" })
    .selectOption(id);
  const proposal = page.getByRole("combobox", {
    name: "Proposed configuration",
  });
  await proposal.selectOption({ index: 1 });
  await expect(
    page.getByText(/insufficient for a verified upgrade recommendation/),
  ).toBeVisible();
  await expect(page.getByText(/No comparable measurements/)).toBeVisible();
  await expect(page.getByRole("heading", { name: baselineName })).toBeVisible();
  await page
    .getByRole("link", { name: "Compare energy and ownership costs" })
    .click();
  await page
    .getByRole("combobox", { name: "Existing system", exact: true })
    .selectOption(id);
  const energy = page
    .locator(".feature-card")
    .filter({ has: page.getByRole("heading", { name: baselineName }) });
  await expect(energy).toBeVisible();
  await energy.getByLabel("Electricity price (cents/kWh)").fill("20");
  await energy.getByText("development", { exact: true }).click();
  await energy.getByLabel("development active-day hours").fill("10");
  await energy.getByLabel("development watts or lower watts").fill("200");
  await page.getByLabel("Comparison name").fill(baselineName);
  await page.getByRole("button", { name: "Save ownership comparison" }).click();
  await expect(page.getByText("Ownership comparison saved.")).toBeVisible();
  const projections = page.getByRole("table", {
    name: "Recorded assumptions and forecast",
  });
  await expect(
    projections.getByRole("row", { name: "Annual electricity" }),
  ).toContainText("$146.00");
  await other.close();
  await context.close();
});
