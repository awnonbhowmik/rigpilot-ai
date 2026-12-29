import { expect, it } from "vitest";
import { defaultRetailerPreferences } from "@/config/retailers";
import { parseRequirements } from "@/lib/ai/deterministic";
import { confirmBrief, reconciledReview } from "@/lib/ai/reconciliation";
import { schemaVersion, workstationExample } from "@/lib/ai/requirements";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { normalizeObjectives } from "@/schemas/planning";
import type { Draft } from "@/features/catalog/model/draft";
import { componentSchema } from "@/schemas/domain";
import sample from "../../public/catalog-data/sample.json";

const prior = { options: {}, userEvidence: [] };
const fields = (input: string) => parseRequirements(input).rows;
const value = (input: string, name: string) =>
  fields(input).find(({ field }) => field === name)?.value;

it.each([
  ["Under $800.", 80000],
  ["Maximum USD 800.", 80000],
  ["Maximum of $1,000.25.", 100025],
  ["No more than $600.50.", 60050],
  ["Between $600 and $900 for a family PC.", 90000],
  ["Budget $600–$900 for NAS.", 90000],
  ["A $799.99 budget for a desktop.", 79999],
])("extracts a USD ceiling from %s", (text, cents) => {
  expect(value(text, "budget")).toBe(cents);
});

it("keeps a range floor and flags non-USD budgets", () => {
  expect(value("Between $600 and $900.", "budgetFloor")).toBe(60000);
  expect(value("Under $800 CAD for Java.", "budget")).toBeUndefined();
  expect(value("An £800 budget.", "budget")).toBeUndefined();
  expect(
    parseRequirements("A €600 budget.").issues.some(
      ({ code }) => code === "currency",
    ),
  ).toBe(true);
  expect(
    value("GPU costs $450 but I have no set budget.", "budget"),
  ).toBeUndefined();
});

it("records targets, ratios and distinct roles for RAM, VRAM and storage", () => {
  const result = fields(
    "At least 32 GiB RAM. Prefer 64 GB RAM and two 1 TB SSDs. Require 12 GB VRAM.",
  );
  expect(result.filter(({ field }) => field === "ram")).toMatchObject([
    { value: 32, importance: "required", origin: "explicit" },
    { value: 64, importance: "preferred", origin: "derived" },
  ]);
  expect(result.find(({ field }) => field === "storage")?.value).toBe(2000);
  expect(result.find(({ field }) => field === "vram")?.value).toBe(12);
});

it("keeps negated CUDA optional and names exact OS and peripherals", () => {
  const text =
    "Fedora 42 with kernel 6.8. I don't need CUDA. Four monitors plus a Wacom One 14.";
  expect(value(text, "cuda")).toBe(false);
  expect(value(text, "distribution")).toBe("Fedora");
  expect(value(text, "osVersion")).toBe("42");
  expect(value(text, "kernel")).toBe("6.8");
  expect(value(text, "monitors")).toBe(4);
  expect(value(text, "penDisplays")).toBe(1);
  expect(
    parseRequirements("Four monitors and a Wacom display.").issues,
  ).toContainEqual(expect.objectContaining({ code: "peripheral" }));
  expect(
    value("Four monitors and a Wacom display.", "penDisplays"),
  ).toBeUndefined();
});

it("recognizes approved online stores, exclusions, shipping and conditions", () => {
  const text =
    "Only Amazon or Newegg. No Micro Center. Free home delivery only. Use new or refurbished parts.";
  expect(value(text, "allow")).toEqual(["amazon", "newegg"]);
  expect(value(text, "exclude")).toEqual(["micro-center"]);
  expect(value(text, "free")).toBe(true);
  expect(value(text, "condition")).toEqual(["new", "refurbished"]);
  expect(value("Used parts are fine.", "condition")).toEqual(["used"]);
  expect(
    value(
      "NVIDIA only. Micro-ATX or smaller. Low power consumption.",
      "gpuVendor",
    ),
  ).toBe("NVIDIA");
  expect(
    value(
      "NVIDIA only. Micro-ATX or smaller. Low power consumption.",
      "smaller",
    ),
  ).toBe(true);
  expect(
    value(
      "NVIDIA only. Micro-ATX or smaller. Low power consumption.",
      "objective",
    ),
  ).toEqual(["energy"]);
});

it("surfaces incompatible interpretations and gives confirmed values priority over AI", () => {
  const request =
    "Ubuntu for Java. Under $1000. At least 64 GB RAM but 32 GB is sufficient. Windows-only software. Free shipping but paid delivery is fine.";
  const previous = {
    ...prior,
    requirements: {
      budgetCents: 80000,
      workload: "development" as const,
      notes: "Existing",
      operatingSystem: "linux" as const,
      lockedComponentIds: ["preserve"],
      preferences: defaultRetailerPreferences,
    },
  };
  const result = reconciledReview(
    parseRequirements(request),
    previous,
    [],
    {
      version: schemaVersion,
      requirements: [
        {
          field: "budget",
          value: 100000,
          importance: "required",
          phrase: "$1000",
        },
        { field: "vram", value: 12, importance: "required", phrase: "Java" },
      ],
      assumptions: [],
      uncertainties: ["budget", "workload"],
    },
    request,
  );
  expect(result.fields.budget?.row.value).toBe(80000);
  expect(result.fields.budget?.choices).toHaveLength(2);
  expect(result.fields.ram?.choices).toHaveLength(2);
  expect(result.fields.free?.choices).toHaveLength(2);
  expect(result.issues).toContainEqual(
    expect.objectContaining({ code: "operating-system" }),
  );
  expect(
    result.issues.some(({ code }) => code === "budget" || code === "workload"),
  ).toBe(false);
  expect(result.suggestions).toEqual([
    expect.objectContaining({
      field: "vram",
      importance: "preferred",
      origin: "ai",
    }),
  ]);
});

it("applies the workstation brief once without changing snapshots, locks, or user evidence", () => {
  const cpu = componentSchema.parse(sample.find((part) => part.kind === "cpu"));
  const draft: Draft = [{ part: cpu, quantity: 1, locked: true }];
  const userEvidence = [
    {
      id: "local-record",
      subjectId: cpu.id,
      manufacturer: "Owner",
      facts: {},
      license: "Owner fact",
      retrievedAt: "2026-12-27T00:00:00Z",
    },
  ];
  const previous = { options: { bios: "Keep this BIOS" }, userEvidence };
  const review = reconciledReview(
    parseRequirements(workstationExample),
    previous,
    [],
  );
  const rows = Object.values(review.fields).map((item) => item.row);
  const result = confirmBrief({
    rows,
    previous,
    draft,
    preferences: defaultRetailerPreferences,
    notes: workstationExample,
    weights: {},
  });
  const saved = result.settings!;
  expect(saved).toMatchObject({
    requirements: {
      budgetCents: 80000,
      workload: "development",
      secondaryWorkloads: ["machine-learning", "productivity"],
      lockedComponentIds: [cpu.id],
      planning: {
        budgetCeilingExclusive: true,
        caseFormFactor: "mATX",
        objectives: { energy: expect.any(Number) },
      },
      preferences: {
        requireFreeHomeDelivery: true,
        conditions: ["new"],
        excludedRetailers: ["micro-center"],
      },
    },
    options: {
      bios: "Keep this BIOS",
      os: { family: "linux", distribution: "Ubuntu" },
      cuda: { importance: "required" },
      displays: [{ quantity: 4 }],
      peripherals: [{ quantity: 1, deviceId: "wacom-one-14-dtc141" }],
      caseFormFactor: { value: "mATX", importance: "preferred" },
      ramGiB: { value: 64, importance: "preferred" },
    },
    userEvidence,
  });
  expect(saved.options.vramGiB).toBeUndefined();
  expect(saved.options.cuda?.toolkit).toBeUndefined();
  expect(saved.requirements?.minimums?.monitors).toBeUndefined();
  expect(draft).toEqual([{ part: cpu, quantity: 1, locked: true }]);
  const report = compatibilityEngine.evaluate({ ...saved, draft });
  expect(
    report.checks.find(({ rule }) => rule === "display-topology")?.specs
      .simultaneous,
  ).toBe(5);
  expect(
    report.checks.find(({ rule }) => rule === "ram-minimum")?.mandatory,
  ).toBe(false);
  expect(
    report.checks.find(({ rule }) => rule === "cuda-device")?.mandatory,
  ).toBe(true);
});

it("normalizes objective weights reproducibly and requires an authorized hard ceiling", () => {
  expect(normalizeObjectives({ storage: 1, cpu: 1, ram: 1 })).toEqual({
    cpu: 34,
    ram: 33,
    storage: 33,
  });
  expect(
    confirmBrief({
      rows: [
        {
          field: "budget",
          value: 60000,
          importance: "preferred",
          origin: "ai",
        },
      ],
      draft: [],
      previous: prior,
      preferences: defaultRetailerPreferences,
      notes: "Save money.",
      weights: {},
    }).error,
  ).toMatch(/maximum budget/);
});
