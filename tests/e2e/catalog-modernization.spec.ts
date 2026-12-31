import { expect, test } from "@playwright/test";
import axe from "axe-core";

test("filter AMD AM5 processors, keep URL history, compare variants, and add one to a draft", async ({
  page,
}) => {
  await page.goto("/catalog");
  await page
    .getByRole("navigation", { name: "Hardware categories" })
    .getByRole("link", { name: /Processors/ })
    .click();
  const filters = page.getByRole("complementary", { name: "Hardware filters" });
  await filters
    .getByRole("combobox", { name: "Manufacturer", exact: true })
    .selectOption("AMD");
  await filters
    .getByRole("listbox", { name: "Socket", exact: true })
    .selectOption({ label: "AM5" });
  await filters.getByLabel("Minimum CPU cores").fill("6");
  await filters.getByLabel("Maximum CPU cores").fill("8");
  await filters.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/f-socket=AM5/);
  await expect(
    page
      .getByRole("navigation", { name: "Active hardware filters" })
      .getByRole("link", { name: /Remove CPU cores/ }),
  ).toBeVisible();
  await page.reload();
  await expect(filters.getByLabel("Maximum CPU cores")).toHaveValue("8");
  await page.getByRole("link", { name: "List view" }).click();
  await expect(page).toHaveURL(/layout=list/);
  await page.goBack();
  await expect(page).not.toHaveURL(/layout=list/);
  const list = page.getByRole("list", { name: "Hardware results" });
  const compare = list.getByRole("button", { name: /^Compare / });
  await expect(compare.first()).toBeVisible();
  await compare.nth(0).click();
  await compare.nth(1).click();
  await page.getByRole("link", { name: "Compare parts" }).click();
  const table = page.getByRole("table", {
    name: "Specifications, draft fit and purchasing evidence",
  });
  await expect(table.getByRole("columnheader")).toHaveCount(3);
  await expect(
    table.getByRole("rowheader", { name: "Known delivered price before tax" }),
  ).toBeVisible();
  await page.getByLabel("Show differences only").check();
  await expect(
    table.getByRole("rowheader", { name: "Item price", exact: true }),
  ).toHaveCount(0);
  const product = table.getByRole("columnheader").nth(1).getByRole("link");
  const name = await product.innerText();
  await product.click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add to Build", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Processor" }).getByText(name),
  ).toBeVisible();
});

test("use mobile keyboard filters and reflow controls in both themes", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/catalog/category/processors");
  const toggle = page.getByRole("button", { name: "Filters", exact: true });
  await toggle.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Filters" });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("combobox", { name: "Manufacturer", exact: true })
    .selectOption("AMD");
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  for (const theme of ["dark", "light"]) {
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await page.evaluate(axe.source);
    const violations = await page.evaluate(async () => {
      const report = await (window as unknown as { axe: typeof axe }).axe.run({
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
      return report.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target),
      }));
    });
    expect(violations).toEqual([]);
    if (theme === "dark")
      await page.getByRole("button", { name: "Toggle color theme" }).click();
  }
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 720,
    height: 450,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await expect
    .poll(() =>
      page.evaluate(() => ({
        width: innerWidth,
        scale: devicePixelRatio,
        scroll: document.documentElement.scrollWidth,
      })),
    )
    .toEqual({ width: 720, scale: 2, scroll: 720 });
  const search = page.getByRole("combobox", { name: "Search parts" });
  await expect(search).toBeVisible();
  const suggestions = page.waitForResponse(
    (response) =>
      response.url().includes("/api/catalog/suggestions?") && response.ok(),
  );
  await search.fill("Ryzen 5 7");
  const { names } = (await (await suggestions).json()) as { names: string[] };
  expect(names.length).toBeGreaterThan(0);
  expect(names.length).toBeLessThanOrEqual(6);
  await expect(
    page.locator("#hardware-search-suggestions option").first(),
  ).toHaveAttribute("value", names[0]);
  await expect(
    page.getByRole("img", { name: /^3D illustration of / }).first(),
  ).toBeVisible();
});

test("select all eight categories for an $800 draft with missing pricing kept explicit", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/builder/manual");
  await page.getByLabel("Budget (USD)").fill("800");
  await page.getByRole("button", { name: "Set budget" }).click();
  for (const kind of [
    "Processor",
    "Motherboard",
    "Memory",
    "Storage",
    "Graphics card",
    "Case",
    "Power supply",
    "CPU cooler",
  ]) {
    await page
      .getByRole("region", { name: kind, exact: true })
      .getByRole("link", { name: "Choose Component" })
      .click();
    const list = page.getByRole("table", { name: /selection/ });
    if (kind === "Motherboard" || kind === "Memory") {
      await page
        .getByRole("combobox", { name: "Draft compatibility for this page" })
        .selectOption("no-conflict");
      await expect(
        page.getByText(/listings on this page include a matching variant/),
      ).toBeVisible();
    }
    await list
      .getByRole("button", { name: "Add to build", exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/builder\/manual#build-/);
  }
  const summary = page.getByRole("complementary", {
    name: "Current build summary",
  });
  await expect(summary.getByText(/8 parts/)).toBeVisible();
  await expect(summary.getByText("$800.00", { exact: true })).toBeVisible();
  await expect(summary.getByText(/8 unpriced/)).toBeVisible();
  await expect(summary.getByText(/mandatory checks open/)).toBeVisible();
  await page.reload();
  await expect(summary.getByText(/8 parts/)).toBeVisible();
});

test("selects an exact processor variant, switches its illustration, and adds that SKU", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/catalog/category/processors?pick=add");
  const listing = page.getByRole("row").filter({
    has: page.getByRole("combobox", {
      name: "Variant for AMD Ryzen 5",
      exact: true,
    }),
  });
  await expect(listing).toHaveCount(1);
  await listing
    .getByRole("combobox")
    .selectOption({ label: "AMD Ryzen 5 7600 · AM5" });
  const image = listing.getByRole("img");
  await expect(image).toHaveAttribute(
    "alt",
    /^Exact product photo of AMD Ryzen 5 7600 processor/,
  );
  const original = await image.getAttribute("src");
  await listing
    .getByRole("combobox")
    .selectOption({ label: "AMD Ryzen 5 9600 · AM5" });
  await expect(
    listing.getByRole("link", { name: "AMD Ryzen 5 9600", exact: true }),
  ).toBeVisible();
  await expect(image).toHaveAttribute(
    "alt",
    "3D illustration of AMD Ryzen 5 9600",
  );
  await expect(image).toHaveAttribute(
    "src",
    /\/renders\/cpu\/opendb-103ad632-4a9b-4126-9ed9-9d7ef4793060-thumb\.webp$/,
  );
  expect(await image.getAttribute("src")).not.toBe(original);
  await expect(listing.getByText("3D", { exact: true })).toBeVisible();
  await expect(
    listing.getByRole("checkbox", { name: "Compare AMD Ryzen 5 9600" }),
  ).toBeVisible();
  await listing.getByRole("button", { name: "Add to build" }).click();
  await expect(page).toHaveURL(/\/builder\/manual#build-cpu$/);
  await expect(
    page
      .getByRole("region", { name: "Processor", exact: true })
      .getByText("AMD Ryzen 5 9600", { exact: true }),
  ).toBeVisible();
});

test("lists a storage family once and opens the selected capacity's specifications", async ({
  page,
}) => {
  await page.goto("/catalog/category/storage?name=Samsung+990+Pro&pageSize=1");
  const list = page.getByRole("list", { name: "Hardware results" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  const capacity = list.getByRole("combobox", {
    name: "Variant for Samsung 990 Pro",
    exact: true,
  });
  await capacity.selectOption("opendb-18e3b4f5-7f63-4cf9-a266-141344d2cd82");
  await expect(
    list.getByRole("link", { name: /^Samsung 990 Pro 2TB/ }),
  ).toBeVisible();
  await list.getByRole("link", { name: /^Samsung 990 Pro 2TB/ }).click();
  await expect(
    page.getByRole("heading", { name: /^Samsung 990 Pro 2TB/ }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Variant for Samsung 990 Pro", exact: true })
    .selectOption("opendb-d99e2186-facb-4b00-9919-a2abbd8e256b");
  await expect(
    page.getByRole("heading", { name: /^Samsung 990 Pro 4TB/ }),
  ).toBeVisible();
});
