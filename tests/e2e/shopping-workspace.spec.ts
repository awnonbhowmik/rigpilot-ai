import { expect, test } from "@playwright/test";
import axe from "axe-core";

test("opens a credential-free shopping plan from the exact builder draft", async ({
  page,
}) => {
  const privateOperations: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/(?:private-workspace|owner\/)/.test(request.url()))
      privateOperations.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/catalog/category/processors?pick=add");
  const cpu = page.getByRole("row").filter({
    has: page.getByRole("link", { name: "AMD Ryzen 5 7600", exact: true }),
  });
  await cpu.getByRole("button", { name: "Add to build" }).click();
  await page.getByRole("link", { name: "Shopping Plan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Shopping Plan", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Loading private workspace…")).toHaveCount(0);
  const selected = page.getByRole("article", { name: "AMD Ryzen 5 7600" });
  await expect(
    selected.getByRole("img", {
      name: /^Exact product photo of AMD Ryzen 5 7600 processor/,
    }),
  ).toBeVisible();
  await expect(selected.getByText("Selected but unpriced")).toBeVisible();
  await expect(page.getByText("Not selected", { exact: true })).toHaveCount(7);
  await expect(
    page.getByRole("region", { name: "Purchase alternatives" }),
  ).toBeVisible();
  await selected.getByText("Review alternatives", { exact: true }).click();
  await selected.getByLabel("Compare by").selectOption("cheaper");
  await selected.getByRole("button", { name: "Find alternatives" }).click();
  await expect(
    selected.getByText(/No candidate in the reviewed shortlist/),
  ).toBeVisible();
  for (const theme of ["dark", "light"]) {
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await page.evaluate(axe.source);
    const issues = await page.evaluate(async () =>
      (
        await (window as unknown as { axe: typeof axe }).axe.run({
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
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
  expect(privateOperations).toEqual([]);
});
