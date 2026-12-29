import { expect, test } from "@playwright/test";

test("interprets the Ubuntu workstation and applies five simultaneous displays locally", async ({
  page,
}) => {
  await page.goto("/builder");
  const remote: string[] = [];
  page.on("request", (request) => {
    if (
      !request.url().startsWith("http://127.0.0.1:3100") ||
      request.url().includes("/api/owner/ai/")
    )
      remote.push(request.url());
  });
  await page.getByRole("button", { name: "Use workstation example" }).click();
  await page.getByRole("button", { name: "Interpret Requirements" }).click();
  const review = page.getByRole("heading", { name: "Review build brief" });
  await expect(review).toBeVisible();
  await expect(page.getByText("$800.00 maximum")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "RAM", exact: true }).locator("input"),
  ).toHaveValue("64");
  await expect(
    page.getByRole("combobox", { name: "Importance for ram", exact: true }),
  ).toHaveValue("preferred");
  await expect(
    page.getByRole("combobox", { name: "Linux distribution", exact: true }),
  ).toHaveValue("Ubuntu");
  await expect(
    page
      .getByRole("region", { name: "Primary workload", exact: true })
      .getByRole("combobox", { name: "Primary workload", exact: true }),
  ).toHaveValue("development");
  await expect(
    page
      .getByRole("region", { name: "Secondary workloads", exact: true })
      .getByLabel("Machine learning"),
  ).toBeChecked();
  await expect(
    page.getByRole("combobox", { name: "CUDA capability", exact: true }),
  ).toHaveValue("true");
  await expect(
    page.getByRole("textbox", { name: "Regular monitors", exact: true }),
  ).toHaveValue("4");
  await expect(
    page.getByRole("textbox", { name: "Wacom One 14 displays", exact: true }),
  ).toHaveValue("1");
  await expect(
    page.getByRole("combobox", { name: "Case form factor", exact: true }),
  ).toHaveValue("mATX");
  await expect(
    page.getByRole("combobox", {
      name: "Importance for case form factor",
      exact: true,
    }),
  ).toHaveValue("preferred");
  await expect(
    page
      .getByRole("region", { name: "Workload priorities", exact: true })
      .getByLabel("Energy efficiency"),
  ).toBeChecked();
  await expect(
    page
      .getByRole("region", { name: "Component conditions", exact: true })
      .getByLabel("new"),
  ).toBeChecked();
  await expect(
    page.getByRole("combobox", { name: "Free home delivery", exact: true }),
  ).toHaveValue("true");
  await expect(
    page
      .getByRole("region", { name: "Excluded retailers", exact: true })
      .getByLabel("Micro Center"),
  ).toBeChecked();
  await expect(
    page.getByRole("region", { name: "GPU VRAM", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Apply to Build" }),
  ).toBeDisabled();
  await page
    .getByLabel("I reviewed the brief and any remaining uncertainties")
    .check();
  await page.getByRole("button", { name: "Apply to Build" }).click();
  await expect(
    page.getByText("Build brief applied to the Manual Builder."),
  ).toBeVisible();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("rigpilot-compatibility-v1") ?? "{}"),
  );
  expect(saved.requirements).toMatchObject({
    budgetCents: 80000,
    planning: { budgetCeilingExclusive: true },
    operatingSystem: "linux",
  });
  expect(saved.options.vramGiB).toBeUndefined();
  expect(saved.options.cuda.toolkit).toBeUndefined();
  await page.getByRole("link", { name: "Open Compatibility Checker" }).click();
  await page.getByLabel("Finding category").selectOption("displays");
  const result = page
    .getByRole("listitem")
    .filter({ hasText: "Simultaneous display topology" });
  await result.getByText("Technical details and evidence").click();
  await expect(result.getByText("simultaneous", { exact: true })).toBeVisible();
  await expect(result.getByText("5", { exact: true })).toBeVisible();
  expect(remote).toEqual([]);
});

test("resolves a budget disagreement, edits RAM and keeps the draft locked", async ({
  page,
}) => {
  await page.goto("/catalog?source=demo&kind=cpu");
  await page
    .getByRole("link", { name: "Specifications for Sample Socket A Processor" })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Sample Socket A Processor",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add to Build", exact: true }).click();
  await page
    .getByRole("button", { name: "Lock Sample Socket A Processor" })
    .click();
  await page.goto("/builder");
  await page.getByLabel("Budget (USD)", { exact: true }).fill("800");
  await page
    .getByLabel("What do you need this PC to do?")
    .fill("Under $1,000 for Java and at least 32 GB RAM.");
  await page.getByRole("button", { name: "Interpret Requirements" }).click();
  await expect(
    page.getByText("Review different values for maximum budget."),
  ).toBeVisible();
  await page
    .getByLabel("I reviewed the brief and any remaining uncertainties")
    .check();
  await expect(
    page.getByRole("button", { name: "Apply to Build" }),
  ).toBeDisabled();
  await page.getByLabel("Resolve maximum budget").selectOption("0");
  const ram = page
    .getByRole("region", { name: "RAM", exact: true })
    .locator("input");
  await ram.fill("48");
  await ram.press("Tab");
  await page
    .getByLabel("I reviewed the brief and any remaining uncertainties")
    .check();
  await page.getByRole("button", { name: "Apply to Build" }).click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("rigpilot-compatibility-v1") ?? "{}"),
  );
  expect(saved.requirements).toMatchObject({
    budgetCents: 80000,
    lockedComponentIds: ["demo-cpu-a"],
  });
  expect(saved.options.ramGiB).toEqual({ value: 48, importance: "required" });
  await page.goto("/builder/manual");
  await expect(
    page.getByRole("button", { name: "Unlock Sample Socket A Processor" }),
  ).toBeVisible();
});

test("anonymous requests cannot read provider settings or invoke either provider", async ({
  request,
}) => {
  for (const provider of ["gemini", "ollama"]) {
    expect(
      (
        await request.post("/api/owner/ai/interpret", {
          data: { provider, request: "64 GB RAM", consent: true },
        })
      ).status(),
    ).toBe(401);
  }
  expect((await request.get("/api/owner/ai/settings")).status()).toBe(401);
  expect(
    (
      await request.post("/api/owner/ai/settings", {
        data: { enabled: true, acknowledged: true },
      })
    ).status(),
  ).toBe(401);
});
