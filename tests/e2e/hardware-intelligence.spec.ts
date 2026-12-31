import { expect, test } from "@playwright/test";
import axe from "axe-core";

test.use({ serviceWorkers: "block" });

test("restores credited exact product photos and keeps board evidence visible", async ({
  page,
}) => {
  const ryzen = "opendb-7564da71-725e-4a56-9d79-d80377b7a92f";
  await page.goto(`/catalog/${ryzen}`);
  const image = page.getByRole("img", {
    name: /^Exact product photo of AMD Ryzen 5 5600G processor/,
  });
  await expect(
    page.getByText("Exact product photo", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(539);
  await expect(page.locator("figcaption")).toContainText("FritzchensFritz");
  await expect(page.getByRole("link", { name: "CC0-1.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/publicdomain/zero/1.0/",
  );

  await page.route("**/hardware-images/exact/ryzen-5-5600g.webp", (route) =>
    route.abort(),
  );
  await page.reload();
  await expect(
    page.getByRole("img", { name: "Illustration of processor package" }),
  ).toBeVisible();
  await expect(image).toHaveCount(0);
  await expect(page.locator("figcaption")).toHaveCount(0);
  await page.goto("/catalog/opendb-eb69638a-40e5-4e10-b550-e6780e11ec32");
  await expect(
    page.getByRole("img", { name: /^3D illustration of / }),
  ).toBeVisible();
  await page.getByText("Reviewed sources and scope", { exact: true }).click();
  await expect(page.getByText(/Minimum BIOS P1.80/)).toBeVisible();
});

test("identifies a generated illustration and falls back if its asset fails", async ({
  page,
}) => {
  await page.goto("/catalog/opendb-47be70e3-d8c1-4ffe-b74a-9b0dcc71a7ee");
  const image = page.getByRole("img", {
    name: /^AI illustration of the Noctua NH-D15 chromax.black/,
  });
  await expect(
    page.getByText("AI illustration", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(720);

  await page.route("**/hardware-images/ai/nh-d15-chromax-black.webp", (route) =>
    route.abort(),
  );
  await page.reload();
  await expect(
    page.getByRole("img", {
      name: "Illustration of tower-style CPU air cooler",
    }),
  ).toBeVisible();
  await expect(page.getByText("AI illustration", { exact: true })).toHaveCount(
    0,
  );
});

test("plans a real accessory on mobile and separates unpriced from already-owned units", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/catalog/accessories");
  const fan = page.locator(".feature-card").filter({
    has: page.getByRole("heading", {
      name: "Noctua NF-P12 redux-1700 PWM",
      exact: true,
    }),
  });
  const images = page.getByRole("img", { name: /^3D illustration of / });
  await expect(images).toHaveCount(10);
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(540);
  }
  const sources = await images.evaluateAll((items) =>
    items.map((item) => item.getAttribute("src")),
  );
  expect(new Set(sources).size).toBe(10);
  await expect(page.getByRole("link", { name: "Photo credits" })).toHaveCount(
    0,
  );
  await fan.getByRole("button", { name: "Add accessory" }).click();
  await expect(fan.getByRole("status")).toHaveText(
    "Added to the current draft.",
  );
  await page.getByRole("link", { name: "Open Manual Builder" }).click();
  const section = page.getByRole("region", {
    name: "Accessories",
    exact: true,
  });
  await expect(section.getByText(/1 to purchase/)).toBeVisible();
  const summary = page.getByRole("complementary", {
    name: "Current build summary",
  });
  await expect(summary.getByText(/1 unpriced/)).toBeVisible();
  const owned = section.getByRole("combobox", {
    name: "Owned units for Noctua NF-P12 redux-1700 PWM",
  });
  await owned.selectOption("1");
  await expect(section.getByText(/0 to purchase/)).toBeVisible();
  await page.reload();
  await expect(owned).toHaveValue("1");
  await page.goto("/catalog/accessories");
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
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    if (theme === "dark")
      await page.getByRole("button", { name: "Toggle color theme" }).click();
  }
});

test("preserves legacy image and icon URLs", async ({ request }) => {
  for (const [legacy, current] of [
    [
      "/catalog-data/images/ryzen-5-5600g.webp",
      "/hardware-images/exact/ryzen-5-5600g.webp",
    ],
    [
      "/hardware-images/rendered-opendb-7564da71-725e-4a56-9d79-d80377b7a92f.webp",
      "/hardware-images/exact/ryzen-5-5600g.webp",
    ],
    [
      "/hardware-images/ryzen-5-5600g.webp",
      "/hardware-images/exact/ryzen-5-5600g.webp",
    ],
    [
      "/hardware-images/rendered-opendb-103ad632-4a9b-4126-9ed9-9d7ef4793060-thumb.webp",
      "/hardware-images/renders/cpu/opendb-103ad632-4a9b-4126-9ed9-9d7ef4793060-thumb.webp",
    ],
    [
      "/hardware-images/ai-nh-d15-chromax-black-thumb.webp",
      "/hardware-images/ai/nh-d15-chromax-black-thumb.webp",
    ],
    [
      "/hardware-images/figures/ssd-sata.svg",
      "/hardware-images/figures/storage.svg",
    ],
    [
      "/hardware-images/figures/accessory.svg",
      "/hardware-images/figures/adapter.svg",
    ],
    ["/workstation.webp", "/images/workstation.webp"],
    ["/icon.svg", "/icons/rigpilot.svg"],
  ]) {
    const alias = await request.get(legacy, { maxRedirects: 0 });
    expect(alias.status()).toBe(307);
    expect(alias.headers().location).toBe(current);
    const [original, relocated] = await Promise.all([
      request.get(legacy),
      request.get(current),
    ]);
    await expect(original).toBeOK();
    await expect(relocated).toBeOK();
    expect(await original.body()).toEqual(await relocated.body());
  }
  expect(
    (await request.get("/hardware-images/unknown-model.webp")).status(),
  ).toBe(404);
});
