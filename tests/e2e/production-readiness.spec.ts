import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import axe from "axe-core";

test("serves a minimal deployment version and denies anonymous owner operations", async ({
  request,
}) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  const payload = await response.json();
  expect(Object.keys(payload).sort()).toEqual([
    "builtAt",
    "mode",
    "revision",
    "status",
    "version",
  ]);
  expect(payload).toMatchObject({
    status: "ok",
    mode: "demonstration",
    version: "1.0.0-rc.1",
  });
  expect(response.headers()["cache-control"]).toContain("no-store");
  if (process.env.GITHUB_SHA)
    expect(payload.revision).toBe(process.env.GITHUB_SHA);
  for (const route of [
    "/api/private-workspace?view=diagnostics",
    "/api/private-workspace?view=export",
    "/api/performance-owner",
    "/api/owner/session",
    "/api/owner/optimizer-catalog",
  ]) {
    const read = await request.get(route);
    expect(read.status()).toBe(401);
    expect(read.headers()["cache-control"]).toContain("no-store");
    expect((await request.post(route, { data: {} })).status()).toBe(401);
  }
});

test("public workspace controls stay keyboard accessible in both themes", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/settings");
  const menu = page.getByRole("button", { name: "Open navigation" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Workspace navigation" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  for (const theme of ["dark", "light"]) {
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await page.evaluate(axe.source);
    const report = await page.evaluate(async () => {
      const engine = (window as unknown as { axe: typeof axe }).axe;
      const result = await engine.run({
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
      return result.violations.map(({ id, nodes }) => ({
        id,
        selectors: nodes.map(({ target }) => target),
      }));
    });
    expect(report).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    if (theme === "dark")
      await page.getByRole("button", { name: "Toggle color theme" }).click();
  }
  await page.setViewportSize({ width: 768, height: 1024 });
  for (const route of ["/catalog", "/optimizer", "/compare", "/ownership"]) {
    await page.goto(route);
    await expect(
      page.getByRole("button", { name: "Open navigation" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      route,
    ).toBeLessThanOrEqual(768);
  }
});

test("a signed-in owner can check readiness and revoke the session across tabs", async ({
  browser,
}) => {
  const fixture = process.env.RIGPILOT_OWNER_E2E_FIXTURE;
  test.skip(!fixture, "Requires the disposable PostgreSQL owner fixture.");
  test.setTimeout(120_000);
  const origin = "http://127.0.0.1:3103";
  const tokens = JSON.parse(await readFile(fixture!, "utf8")) as string[];
  const token = tokens[2];
  const context = await browser.newContext({ baseURL: origin });
  try {
    await context.addCookies([
      {
        name: "better-auth.session_token",
        value: token,
        url: origin,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    const settings = await context.newPage();
    const other = await context.newPage();
    const response = await other.goto("/systems");
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(
      other.getByRole("button", { name: "Add existing system" }),
    ).toBeVisible();
    await settings.bringToFront();
    await settings.goto("/settings");
    await settings
      .getByRole("button", { name: "Check workspace readiness" })
      .click();
    await expect(
      settings.getByText(/Objects verified through 0005/),
    ).toBeVisible();
    await expect(
      settings.getByText(/Required runtime permissions verified/),
    ).toBeVisible();
    const catalog = await context.request.get(
      "/api/owner/optimizer-catalog?socket=AM5&cuda=true",
    );
    expect(catalog.status()).toBe(200);
    expect((await catalog.json()).items).toEqual([]);
    const signOut = settings.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/auth/sign-out" &&
        response.request().method() === "POST",
    );
    await settings
      .getByRole("button", { name: "Sign out", exact: true })
      .click();
    expect((await signOut).status()).toBe(200);
    const expired = await context.request.get("/api/owner/session", {
      headers: { Cookie: `better-auth.session_token=${token}` },
    });
    expect(expired.status()).toBe(401);
    await expect(
      settings.getByRole("button", { name: "Sign in with GitHub" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      other.getByRole("heading", { name: "Private workspace" }),
    ).toBeVisible({ timeout: 15_000 });
  } finally {
    await context.close();
  }
});
