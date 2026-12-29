import { expect, test } from "@playwright/test";

test("browse the licensed sample, filter, and inspect source-backed details", async ({
  page,
}) => {
  await page.goto("/catalog");
  await expect(
    page.getByRole("heading", { name: "Hardware Catalog" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "BuildCores OpenDB" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page.getByText("Page 2")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption("gpu");
  await page.getByLabel("Minimum VRAM (GiB)").fill("16");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(
    page.getByRole("link", {
      name: "Specifications for Sapphire PULSE Radeon RX 7800 XT 16 GB",
    }),
  ).toBeVisible();
  await page
    .getByRole("link", {
      name: "Specifications for Sapphire PULSE Radeon RX 7800 XT 16 GB",
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Technical specifications" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Pinned source record" }),
  ).toHaveAttribute("href", /7ce5f4628d/);
  await expect(page.getByText("CUDA support", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Unknown", { exact: true }).first(),
  ).toBeVisible();
});

test("add, lock, and restore a browser-local draft with demo or real parts", async ({
  page,
}) => {
  await page.goto("/catalog?source=demo&kind=storage");
  await expect(page.getByText("Demo fixture", { exact: true })).toBeVisible();
  await page
    .getByRole("link", { name: "Specifications for Sample 2 TB NVMe SSD" })
    .click();
  await page.getByRole("button", { name: "Add to Build" }).click();
  await expect(
    page.getByRole("heading", { name: "Manual Builder" }),
  ).toBeVisible();
  await page.getByLabel("Quantity for Sample 2 TB NVMe SSD").selectOption("2");
  await page
    .getByRole("button", { name: "Lock Sample 2 TB NVMe SSD", exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByLabel("Quantity for Sample 2 TB NVMe SSD"),
  ).toHaveValue("2");
  await expect(
    page.getByRole("button", { name: "Remove Sample 2 TB NVMe SSD" }),
  ).toBeDisabled();
  await expect(
    page.getByText("Pricing unavailable until retailer offers are available."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Unlock Sample 2 TB NVMe SSD" })
    .click();
  await page
    .getByRole("button", { name: "Remove Sample 2 TB NVMe SSD" })
    .click();
  await expect(
    page.getByRole("region", { name: "Storage" }).getByText("No part selected"),
  ).toBeVisible();
});

test("add a real CPU from a category search and show user-entered evidence", async ({
  page,
}) => {
  await page.goto("/builder/manual");
  await page
    .getByRole("region", { name: "Processor" })
    .getByRole("link", { name: "Choose Component" })
    .click();
  await page
    .getByRole("link", { name: "Specifications for AMD Ryzen 5 7600" })
    .click();
  await expect(
    page.getByRole("heading", { name: "AMD Ryzen 5 7600", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add to Build", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "Processor" })
      .getByText("AMD Ryzen 5 7600"),
  ).toBeVisible();
  await page.getByText("Add specifications for a part you own").click();
  await page
    .locator(".custom-entry")
    .getByLabel("Category")
    .selectOption("motherboard");
  await page.getByLabel("Part name").fill("Owned LGA motherboard");
  await page.getByLabel("Socket", { exact: true }).fill("LGA 1700");
  await page.getByRole("button", { name: "Add user-entered part" }).click();
  await expect(
    page.getByRole("region", { name: "Motherboard" }).getByText("User-entered"),
  ).toBeVisible();
  await expect(
    page.getByText("CPU socket conflicts with the recorded specifications."),
  ).toBeVisible();
});
