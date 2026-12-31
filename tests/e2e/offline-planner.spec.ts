import { expect, test } from "@playwright/test";

test("installs with local icons, plans offline and caches only public assets", async ({
  page,
  context,
}) => {
  const manifest = await page.request.get("/manifest.webmanifest");
  await expect(manifest).toBeOK();
  const metadata = await manifest.json();
  expect(metadata.display).toBe("standalone");
  expect(metadata.start_url).toBe("/dashboard");
  expect(metadata.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sizes: "192x192", purpose: "any" }),
      expect.objectContaining({ sizes: "512x512", purpose: "maskable" }),
    ]),
  );
  for (const { src } of metadata.icons) {
    const icon = await page.request.get(src);
    await expect(icon).toBeOK();
    expect(icon.headers()["content-type"]).toContain("image/png");
  }
  await page.goto("/catalog");
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), {
      timeout: 15_000,
    })
    .toBe(true);
  await page.getByRole("link", { name: "Offline planner" }).click();
  await expect(page.getByLabel("Part", { exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Download public catalog" }).click();
  await expect(page.getByText(/634 public parts available/)).toBeVisible();
  const auth = await page.evaluate(async () => {
    const urls = [
      "/api/private-workspace",
      "/api/performance-owner",
      "/api/owner/settings",
      "/api/auth/get-session",
    ];
    return Promise.all(urls.map(async (url) => (await fetch(url)).status));
  });
  expect(auth.slice(0, 3)).toEqual([401, 401, 401]);
  const cached = await page.evaluate(async () =>
    (
      await Promise.all(
        (await caches.keys())
          .filter((key) => key.startsWith("rigpilot-public-"))
          .map(async (key) =>
            (await (await caches.open(key)).keys()).map(
              (request) => new URL(request.url).pathname,
            ),
          ),
      )
    ).flat(),
  );
  expect(cached).toContain("/catalog-data/discovery.json");
  expect(
    cached.every(
      (path) =>
        path === "/theme.js" ||
        /^\/(offline\/|icons\/|catalog-data\/|hardware-images\/|benchmark-data\/)/.test(
          path,
        ),
    ),
  ).toBe(true);
  const imagePaths = [
    "/hardware-images/ai/nh-d15-chromax-black-thumb.webp",
    "/hardware-images/exact/ryzen-5-7600-thumb.webp",
    "/hardware-images/renders/cpu/opendb-103ad632-4a9b-4126-9ed9-9d7ef4793060-thumb.webp",
  ];
  for (const path of imagePaths) {
    expect(
      await page.evaluate(async (url) => (await fetch(url)).ok, path),
    ).toBe(true);
  }
  const redirectedPhoto = await page.evaluate(async () => {
    const response = await fetch("/hardware-images/ryzen-5-7600-thumb.webp");
    return { status: response.status, path: new URL(response.url).pathname };
  });
  expect(redirectedPhoto).toEqual({ status: 200, path: imagePaths[1] });
  await context.setOffline(true);
  for (const path of imagePaths) {
    expect(
      await page.evaluate(async (url) => (await fetch(url)).ok, path),
    ).toBe(true);
  }
  await page.goto("/builder/manual");
  await expect(
    page.getByRole("heading", { name: "Offline Planner" }),
  ).toBeVisible();
  await expect(page.getByText("Offline · Saved public data")).toBeVisible();
  await page.getByRole("button", { name: "Download public catalog" }).click();
  await expect(page.getByText(/634 public parts available/)).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Filter parts" })
    .fill("Ryzen 5 7600");
  await page
    .getByLabel("Part", { exact: true })
    .selectOption({ label: "AMD Ryzen 5 7600" });
  await page.getByRole("button", { name: "Add to local draft" }).click();
  await expect(
    page.getByText("Local draft saved in this browser."),
  ).toBeVisible();
  const cpuPhoto = page.getByRole("img", {
    name: /^Exact product photo of AMD Ryzen 5 7600 processor/,
  });
  await expect
    .poll(() => cpuPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(96);
  await expect(page.getByRole("link", { name: "CC0-1.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/publicdomain/zero/1.0/",
  );
  await page
    .getByLabel("Describe your workload")
    .fill(
      "Build a Linux workstation under $800 for development with 32 GB RAM.",
    );
  await page.getByRole("button", { name: "Interpret locally" }).click();
  await expect(page.getByText(/Review the interpreted brief/)).toBeVisible();
  await page.getByRole("button", { name: "Check draft compatibility" }).click();
  await expect(page.getByText(/^Compatibility:/)).toBeVisible();
  await page.getByRole("button", { name: "Generate build options" }).click();
  await expect(page.getByText(/Prices are unavailable offline/)).toBeVisible({
    timeout: 15_000,
  });
  await page
    .getByRole("searchbox", { name: "Filter parts" })
    .fill("Noctua NH-D15 chromax.black");
  await page
    .getByLabel("Part", { exact: true })
    .selectOption({ label: "Noctua NH-D15 chromax.black Air 165mm Black" });
  await page.getByRole("button", { name: "Add to local draft" }).click();
  const illustration = page.getByRole("img", {
    name: /^AI illustration of the Noctua NH-D15 chromax.black/,
  });
  await expect(
    page.locator("#draft").getByText("· AI illustration", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      illustration.evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBe(96);
  await context.setOffline(false);
});
