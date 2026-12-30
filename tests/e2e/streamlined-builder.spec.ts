import { expect, test } from "@playwright/test";
import axe from "axe-core";

const cpu = "AMD Ryzen 5 7600";
const upgrade = "AMD Ryzen 7 7800X3D";

test("sorts an explicit picker, retains grid choice, returns to a row, and protects an exact locked replacement", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  await page.goto("/builder/manual");
  const processor = page.getByRole("region", {
    name: "Processor",
    exact: true,
  });
  await processor.getByRole("link", { name: "Choose Component" }).click();
  let table = page.getByRole("table", { name: "Processor selection" });
  await expect(
    table.getByRole("columnheader", { name: /Cores \/ threads/ }),
  ).toBeVisible();
  const sort = table.getByRole("button", {
    name: "Sort this page by Cores / threads",
  });
  await sort.focus();
  await page.keyboard.press("Enter");
  await expect(
    table.getByRole("columnheader", { name: /Cores \/ threads/ }),
  ).toHaveAttribute("aria-sort", "ascending");
  await page.getByRole("link", { name: "Grid view" }).click();
  await expect(
    page.getByRole("list", { name: "Hardware results" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("list", { name: "Hardware results" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "List view" }).click();
  table = page.getByRole("table", { name: "Processor selection" });
  const first = table
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: cpu, exact: true }) });
  const second = table
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: upgrade, exact: true }) });
  await first.getByRole("checkbox", { name: `Compare ${cpu}` }).check();
  await second.getByRole("checkbox", { name: `Compare ${upgrade}` }).check();
  await expect(page.getByRole("link", { name: "Compare parts" })).toBeVisible();
  await first.getByRole("button", { name: "Add to build" }).click();
  await expect(page).toHaveURL(/\/builder\/manual#build-cpu$/);
  await expect(processor.getByText(cpu, { exact: true })).toBeVisible();
  const replacement = await processor
    .getByRole("link", { name: "Replace" })
    .getAttribute("href");
  await processor.getByRole("button", { name: `Lock ${cpu}` }).click();
  await page.goto(replacement!);
  await expect(
    table.getByRole("button", { name: "Build slot locked" }).first(),
  ).toBeDisabled();
  await page.getByRole("link", { name: "Back to your build" }).click();
  await processor.getByRole("button", { name: `Unlock ${cpu}` }).click();
  await processor.getByRole("link", { name: "Replace" }).click();
  await second.getByRole("button", { name: "Replace" }).click();
  await expect(page).toHaveURL(/\/builder\/manual#build-cpu$/);
  await expect(processor.getByText(upgrade, { exact: true })).toBeVisible();
  await expect(processor.getByText(cpu, { exact: true })).toHaveCount(0);
});

test("presents graphics selection with mobile sorting, fit and unknown price in both themes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseScripts!: () => void;
  const scriptsReady = new Promise<void>((resolve) => {
    releaseScripts = resolve;
  });
  await page.route("**/_next/static/chunks/**/*.js", async (route) => {
    await scriptsReady;
    await route.continue();
  });
  const sort = page.getByRole("combobox", {
    name: "Sort this page",
    exact: true,
  });
  try {
    await page.goto("/catalog/category/graphics-cards?pick=add", {
      waitUntil: "commit",
    });
    await expect(sort).toBeDisabled();
  } finally {
    releaseScripts();
  }
  const table = page.getByRole("table", { name: "Graphics card selection" });
  await expect(table).toBeVisible();
  await sort.selectOption("Board power|desc");
  await expect(
    table.getByRole("columnheader", { name: /Board power/ }),
  ).toHaveAttribute("aria-sort", "descending");
  await expect(table.getByText("Price unchecked").first()).toBeVisible();
  await expect(table.getByText("Active displays").first()).toBeVisible();
  for (const theme of ["dark", "light"]) {
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.evaluate(axe.source);
    const issues = await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run({
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
        })
      ).violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target),
      })),
    );
    expect(issues).toEqual([]);
    if (theme === "dark")
      await page.getByRole("button", { name: "Toggle color theme" }).click();
  }
});
