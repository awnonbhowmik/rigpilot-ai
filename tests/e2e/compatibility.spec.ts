import { expect, test } from "@playwright/test";

test("quantity changes update findings and catalog filters use the same local draft", async ({
  page,
}) => {
  const remoteRequests: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://127.0.0.1:3100"))
      remoteRequests.push(request.url());
  });
  await page.goto("/catalog?source=demo&kind=motherboard");
  await page
    .getByRole("link", {
      name: "Specifications for Sample Socket A Motherboard",
    })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Sample Socket A Motherboard",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add to Build", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Lock Sample Socket A Motherboard" }),
  ).toBeVisible();
  await page.goto("/catalog?source=demo&kind=memory");
  await expect(page.getByText("Draft conflict", { exact: true })).toBeVisible();
  await page
    .getByLabel("Draft compatibility for this page")
    .selectOption("incompatible");
  await expect(
    page.getByText("1 of 2 parts on this page match the draft filter."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", {
      name: "Specifications for Sample 16 GiB DDR4 Kit",
    }),
  ).toBeVisible();
  await page
    .getByLabel("Draft compatibility for this page")
    .selectOption("no-conflict");
  await page
    .getByRole("link", { name: "Specifications for Sample 32 GiB DDR5 Kit" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Sample 32 GiB DDR5 Kit", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add to Build", exact: true }).click();
  await page
    .getByLabel("Quantity for Sample 32 GiB DDR5 Kit")
    .selectOption("3");
  await page.getByRole("link", { name: "Open Compatibility Checker" }).click();
  await page.getByLabel("Finding category").selectOption("memory");
  await page.getByLabel("Finding severity").selectOption("error");
  await expect(
    page.getByText("The documented DIMMs already exceed physical slots."),
  ).toBeVisible();
  await page.getByText("Technical details and evidence").click();
  await expect(
    page.getByText("memory-slots v1", { exact: false }),
  ).toBeVisible();
  expect(remoteRequests).toEqual([]);
});

test("user-edited specs and saved minimums recalculate the browser draft", async ({
  page,
}) => {
  await page.goto("/builder/manual");
  await page.getByText("Add specifications for a part you own").click();
  await page
    .locator(".custom-entry")
    .getByLabel("Category")
    .selectOption("memory");
  await page.getByLabel("Part name").fill("Owned DDR5 kit");
  await page.getByLabel("RAM generation").selectOption("DDR5");
  await page.getByLabel("Capacity per kit (GiB)").fill("32");
  await page.getByLabel("Modules per kit").fill("2");
  await page.getByRole("button", { name: "Add user-entered part" }).click();
  await page.getByText("Compatibility requirements and evidence").click();
  await page.getByLabel("Minimum RAM (GiB)").fill("64");
  await page
    .getByRole("button", { name: "Save compatibility requirements" })
    .click();
  await expect(
    page.getByText("Minimum RAM capacity conflicts with the recorded limits."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit specifications" }).click();
  await page.getByLabel("Capacity per kit (GiB)").fill("64");
  await page.getByRole("button", { name: "Save specifications" }).click();
  await expect(
    page.getByText("Minimum RAM capacity conflicts with the recorded limits."),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Open Compatibility Checker" }).click();
  await page.getByLabel("Finding category").selectOption("requirements");
  await expect(
    page.getByText(
      "Minimum RAM capacity matches the recorded limits. Some inputs are unreviewed or illustrative.",
    ),
  ).toBeVisible();
});
