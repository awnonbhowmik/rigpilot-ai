import { describe, expect, it } from "vitest";
import { demonstrationInput } from "@/features/optimizer/demo";
import { defaultRetailerPreferences } from "@/config/retailers";
import { parseRequirements } from "@/lib/ai/deterministic";
import { confirmBrief, reconciledReview } from "@/lib/ai/reconciliation";
import { workstationExample } from "@/lib/ai/requirements";
import { type Draft } from "@/features/catalog/model/draft";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { draftKey } from "@/features/optimizer/model/candidates";
import {
  optimizationContextSchema,
  type OptimizationInput,
} from "@/features/optimizer/model/context";
import { buildCosts, reviewOffer } from "@/features/optimizer/model/costing";
import {
  fullOptimizerReport,
  optimizationEngine,
} from "@/features/optimizer/model/engine";
import { dominates, scoreCohort } from "@/features/optimizer/model/objectives";
import {
  restrictPurchasing,
  searchAllowance,
} from "@/features/optimizer/model/pricing-plan";
import { componentSchema } from "@/schemas/domain";
import { retailerResultSchema } from "@/schemas/retailer";
import type { Component } from "@/types/domain";
import expanded from "../../public/catalog-data/optimizer.json";

const evaluatedAt = "2026-12-28T10:00:00Z";
const source = {
  mode: "external" as const,
  provider: "synthetic-test",
  reference: "synthetic benchmark fixture",
  verifiedAt: evaluatedAt,
  retrievedAt: evaluatedAt,
};
const entry = (
  part: Component,
  quantity = 1,
  locked = false,
): Draft[number] => ({ part, quantity, locked });
function part(kind: Component["kind"], fields: Record<string, unknown> = {}) {
  return componentSchema.parse({
    id: kind,
    name: `Synthetic ${kind}`,
    kind,
    source,
    ...fields,
  });
}
const cpu = part("cpu", {
  socket: "AM5",
  supportedMemory: ["DDR5"],
  integratedGraphics: true,
});
const board = part("motherboard", {
  socket: "AM5",
  memoryGeneration: "DDR5",
  memorySlots: 2,
  maxMemoryGiB: 64,
  formFactor: "mATX",
});
const memory = part("memory", {
  generation: "DDR5",
  capacityGiB: 32,
  moduleCount: 2,
});
const storage = part("storage", {
  interface: "NVMe",
  formFactor: "M.2-2280",
  capacityGB: 1000,
});
const gpu = part("gpu", {
  lengthMm: 220,
  slotsWide: 2,
  cuda: true,
  gpuManufacturer: "NVIDIA",
  maxDisplays: 4,
  powerConnectors: ["1 × PCIe 8-pin"],
});
const psu = part("psu", {
  capacityWatts: 650,
  formFactor: "ATX",
  connectors: ["1 × ATX 24-pin", "1 × EPS 8-pin", "1 × PCIe 6+2-pin"],
});
const enclosure = part("case", {
  supportedMotherboardSizes: ["mATX"],
  maxGpuLengthMm: 300,
  maxCoolerHeightMm: 170,
  dimensions: { widthMm: 180, lengthMm: 400, heightMm: 380 },
});
const cooling = part("cooling", { supportedSockets: ["AM5"], heightMm: 120 });
const core = [cpu, board, memory, storage, psu, enclosure, cooling];

function fixture(extra: Partial<OptimizationInput> = {}): OptimizationInput {
  return {
    requirements: {
      budgetCents: 80_000,
      workload: "general",
      operatingSystem: "either",
      notes: "Synthetic tests",
      lockedComponentIds: [],
      preferences: defaultRetailerPreferences,
      planning: { includesShipping: true, includesTax: false },
    },
    evaluatedAt,
    components: core,
    draft: [],
    limits: {
      perCategory: 20,
      beam: 90,
      iterations: 12_000,
      completed: 150,
      milliseconds: 10_000,
    },
    ...extra,
  };
}
function quote(
  component: Component,
  priceCents = 1_000,
  detail: Record<string, unknown> = {},
  quantity = 16,
) {
  return {
    confirmedMatch: false,
    availableQuantity: quantity,
    offer: retailerResultSchema.parse({
      id: `test-${component.id}`,
      componentId: component.id,
      title: `Synthetic offer ${component.id}`,
      retailerId: "newegg",
      condition: "new",
      marketplace: false,
      currency: "USD",
      priceCents,
      shippingCents: 0,
      taxCents: 0,
      homeDelivery: true,
      shippingStatus: "confirmed-free",
      availability: "in-stock",
      match: { status: "exact", evidence: ["Synthetic exact match"] },
      source,
      ...detail,
    }),
  };
}
const search = (input: OptimizationInput) =>
  optimizationEngine.optimize(input, { now: () => 0 });
const costs = (input: OptimizationInput) =>
  buildCosts(optimizationContextSchema.parse(input));

it("keeps the reviewed Ubuntu workstation strict, treats the Wacom as a fifth active display, and leaves costs unresolved", () => {
  const previous = { options: {}, userEvidence: [] };
  const review = reconciledReview(
    parseRequirements(workstationExample),
    previous,
    [],
  );
  const { settings } = confirmBrief({
    rows: Object.values(review.fields).map(({ row }) => row),
    previous,
    draft: [],
    preferences: defaultRetailerPreferences,
    notes: workstationExample,
    weights: { energy: 100 },
  });
  expect(settings).toMatchObject({
    requirements: {
      budgetCents: 80_000,
      operatingSystem: "linux",
      planning: { budgetCeilingExclusive: true },
      preferences: {
        conditions: ["new"],
        excludedRetailers: expect.arrayContaining(["micro-center"]),
        requireFreeHomeDelivery: true,
      },
    },
    options: {
      os: { distribution: "Ubuntu" },
      cuda: { importance: "required" },
      ramGiB: { value: 64, importance: "preferred" },
      caseFormFactor: { value: "mATX", importance: "preferred" },
    },
  });
  if (!settings?.requirements)
    throw new Error("The test brief could not be confirmed");
  const components = componentSchema.array().parse(expanded);
  const input = fixture({
    ...settings,
    requirements: settings.requirements,
    components,
    limits: {},
  });
  const result = search(input);
  expect(result.diagnostics.verified).toBe(0);
  expect(result.diagnostics.pruned).toBeGreaterThan(0);
  expect(result.candidates.length).toBeGreaterThan(0);
  for (const build of result.candidates) {
    expect(build.budget).toMatchObject({
      status: "unresolved",
      exclusive: true,
      budgetAmountCents: null,
    });
    expect(
      build.compatibility.checks.find(
        ({ rule }) => rule === "display-topology",
      ),
    ).toMatchObject({ specs: { simultaneous: 5 } });
    expect(build.facts.documentedDisplays).toBeUndefined();
    expect(build.metrics.energy).toBeUndefined();
    expect(
      build.draft.every(({ part }) =>
        components.some(({ id }) => part.id === id),
      ),
    ).toBe(true);
  }
  const exactGpu = components.find(
    ({ id }) => id === "opendb-c52fca1d-a5a6-4fe3-82f7-1ee25bab24f9",
  )!;
  const noIntegrated = componentSchema.parse({
    ...cpu,
    integratedGraphics: false,
  });
  const report = fullOptimizerReport(
    compatibilityEngine,
    optimizationContextSchema.parse(input),
    [entry(noIntegrated), entry(exactGpu)],
  );
  expect(
    report.checks.find(({ rule }) => rule === "display-topology")?.status,
  ).toBe("incompatible");
  expect(
    reviewOffer(
      quote(exactGpu, 30000, {
        shippingCents: null,
        shippingStatus: "unknown",
      }),
      input.requirements.preferences,
      Date.parse(evaluatedAt),
      1,
    ).status,
  ).toBe("shipping-review");
});

describe("candidate search and repeated parts", () => {
  it.each([
    ["AM4", "DDR4"],
    ["AM5", "DDR5"],
    ["LGA1700", "DDR4"],
    ["LGA1700", "DDR5"],
  ] as const)(
    "keeps the %s / %s office platform with integrated graphics",
    (socket, generation) => {
      const platform = [
        componentSchema.parse({
          ...cpu,
          socket,
          supportedMemory: [generation],
        }),
        componentSchema.parse({
          ...board,
          socket,
          memoryGeneration: generation,
        }),
        componentSchema.parse({ ...memory, generation }),
        componentSchema.parse({ ...cooling, supportedSockets: [socket] }),
      ];
      const rest = [storage, psu, enclosure];
      const result = search(fixture({ components: [...platform, ...rest] }));
      expect(
        result.candidates[0].draft.find(({ part }) => part.id === "cpu")?.part,
      ).toMatchObject({ socket, integratedGraphics: true });
      expect(
        result.candidates[0].draft.find(({ part }) => part.id === "memory")
          ?.part,
      ).toMatchObject({ generation });
      expect(
        result.candidates[0].draft.some(({ part }) => part.kind === "gpu"),
      ).toBe(false);
    },
  );

  it("matches independently enumerated builds, keeps incomplete checks and breaks ties stably", () => {
    const second = componentSchema.parse({ ...cpu, id: "cpu-b" });
    const wrong = componentSchema.parse({
      ...cpu,
      id: "cpu-wrong",
      socket: "AM4",
    });
    const costly = componentSchema.parse({ ...cpu, id: "cpu-costly" });
    const fixed = core.slice(1).map((item) => entry(item, 1, true));
    const cpus = [cpu, second, wrong, costly];
    const offers = [
      ...fixed.map(({ part }) => quote(part)),
      ...cpus.map((item) =>
        quote(item, item.id === "cpu-costly" ? 74_000 : 1_000),
      ),
    ];
    const input = fixture({
      draft: fixed,
      components: [...cpus, ...core.slice(1)],
      offers,
    });
    input.requirements.planning!.budgetCeilingExclusive = true;
    const expected = cpus
      .map((item) => [entry(item), ...fixed])
      .filter(
        (build) =>
          compatibilityEngine.evaluate({
            requirements: input.requirements,
            draft: build,
          }).hardConstraints !== "conflict" &&
          build.reduce(
            (total, { part }) =>
              total +
              (offers.find(({ offer }) => offer.componentId === part.id)?.offer
                .priceCents ?? 0),
            0,
          ) < 80_000,
      );
    const results = search(input);
    expect(expected).toHaveLength(2);
    expect(results.candidates.map(({ key }) => key).sort()).toEqual(
      expected.map(draftKey).sort(),
    );
    expect(
      results.candidates.every(
        ({ compatibility }) => compatibility.hardConstraints === "unresolved",
      ),
    ).toBe(true);
    expect(results.candidates.map(({ key }) => key)).toEqual(
      search({
        ...input,
        components: input.components.toReversed(),
      }).candidates.map(({ key }) => key),
    );
    expect(results.diagnostics.reasons.map(({ code }) => code)).toEqual(
      expect.arrayContaining(["budget-bound", "cpu-socket"]),
    );
  });

  it("requires discrete graphics for CUDA and preserves existing storage, GPU and board locks", () => {
    const result = search(
      fixture({
        options: {
          cuda: { importance: "required" },
          storageGB: { value: 2_000, importance: "required" },
        },
        owned: [
          {
            part: storage,
            quantity: 2,
            incurredPerUnitCents: 900,
            replacementPerUnitCents: 1_200,
          },
          { part: gpu, quantity: 1 },
        ],
        draft: [entry(board, 1, true)],
        components: core,
      }),
    );
    expect(result.candidates.length).toBeGreaterThan(0);
    for (const item of result.candidates) {
      expect(item.draft).toEqual(
        expect.arrayContaining([
          entry(board, 1, true),
          entry(gpu),
          entry(storage, 2),
        ]),
      );
      expect(
        item.purchases.find(({ componentId }) => componentId === "storage"),
      ).toMatchObject({
        purchase: 0,
        owned: 2,
        priorCents: 1_800,
        replacementCents: 2_400,
      });
    }
  });

  it("builds a NAS with multiple drives and rejects RAM over physical DIMM limits", () => {
    const result = search(
      fixture({
        options: { storageGB: { value: 3_000, importance: "required" } },
      }),
    );
    expect(result.candidates.length).toBeGreaterThan(0);
    expect(
      result.candidates.every(({ facts }) => (facts.storageGB ?? 0) >= 3_000),
    ).toBe(true);
    const conflict = search(fixture({ draft: [entry(memory, 2, true)] }));
    expect(conflict.candidates).toHaveLength(0);
    expect(
      conflict.diagnostics.reasons.some(({ description }) =>
        description.includes("Locked Synthetic memory"),
      ),
    ).toBe(true);
  });

  it("keeps valid multiple memory kits when enough DIMM slots exist", () => {
    const board4 = componentSchema.parse({
      ...board,
      memorySlots: 4,
      maxMemoryGiB: 128,
    });
    const result = search(
      fixture({
        options: { ramGiB: { value: 64, importance: "required" } },
        components: [...core.filter(({ id }) => id !== board.id), board4],
      }),
    );
    expect(result.candidates.length).toBeGreaterThan(0);
    expect(result.candidates.every(({ facts }) => facts.ramGiB === 64)).toBe(
      true,
    );
  });

  it("rejects known dimensional conflicts with a locked case", () => {
    const result = search(
      fixture({
        draft: [entry(enclosure, 1, true)],
        options: {
          maxCaseDimensionsMm: {
            width: { value: 170, importance: "required" },
          },
        },
      }),
    );
    expect(result.candidates).toHaveLength(0);
    expect(
      result.diagnostics.reasons.some(
        ({ code }) => code === "case-maximum-width",
      ),
    ).toBe(true);
  });

  it("rejects a dedicated GPU with insufficient exact PSU connections", () => {
    const weak = componentSchema.parse({
      ...psu,
      connectors: ["1 × ATX 24-pin", "1 × EPS 8-pin"],
    });
    const result = search(
      fixture({ draft: [entry(gpu, 1, true), entry(weak, 1, true)] }),
    );
    expect(result.candidates).toHaveLength(0);
    expect(
      result.diagnostics.reasons.some(({ code }) => code === "psu-connectors"),
    ).toBe(true);
  });

  it("keeps a required cooler mount unresolved when further hardware is required", () => {
    const result = search(
      fixture({
        draft: [entry(cooling, 1, true)],
        userEvidence: [
          {
            id: "mount-fixture",
            subjectId: cooling.id,
            manufacturer: "Synthetic evidence",
            url: "https://example.com/mount",
            retrievedAt: evaluatedAt,
            license: "Fixture",
            facts: { mountingKit: "required" },
          },
        ],
      }),
    );
    expect(
      result.candidates[0].compatibility.checks.find(
        ({ rule }) => rule === "cooler-mount",
      ),
    ).toMatchObject({ blocksCompletion: true });
    expect(result.candidates[0].accessories).not.toHaveLength(0);
  });

  it("reports search-budget exhaustion and labels credential-free demonstrations", () => {
    const limited = search(fixture({ limits: { iterations: 8, beam: 1 } }));
    expect(limited.diagnostics.considered).toBeLessThanOrEqual(8);
    expect(limited.diagnostics.limits.length).toBeGreaterThan(0);
    const demo = search(demonstrationInput());
    expect(demo.candidates.length).toBeGreaterThan(0);
    expect(
      demo.candidates.every(
        ({ eligibility, illustrative }) =>
          eligibility === "provisional" && illustrative,
      ),
    ).toBe(true);
  });
});

describe("budget and objective evidence", () => {
  it.each([
    ["inclusive boundary", false, 80_000, "verified"],
    ["exclusive boundary", true, 80_000, "violation"],
    ["exclusive one cent below", true, 79_999, "verified"],
  ] as const)("%s", (_label, exclusive, cents, expected) => {
    const input = fixture({ offers: [quote(cpu, cents)] });
    input.requirements.planning!.budgetCeilingExclusive = exclusive;
    expect(costs(input).budget([entry(cpu)]).budget.status).toBe(expected);
  });

  it.each([
    [
      "unknown shipping",
      { shippingStatus: "unknown", shippingCents: null },
      "shipping-review",
    ],
    [
      "expired",
      { source: { ...source, retrievedAt: "2026-12-27T00:00:00Z" } },
      "expired",
    ],
    ["sold out", { availability: "out-of-stock" }, "ineligible"],
    ["wrong condition", { condition: "used" }, "ineligible"],
    [
      "ambiguous match",
      { match: { status: "probable", evidence: ["Fixture"] } },
      "ineligible",
    ],
  ] as const)(
    "%s does not verify the budget",
    (_label, fields, classification) => {
      const offered = quote(cpu, 1_000, fields);
      const input = fixture({ offers: [offered] });
      expect(
        reviewOffer(
          offered,
          input.requirements.preferences,
          Date.parse(evaluatedAt),
          1,
        ).status,
      ).toBe(classification);
      expect(costs(input).budget([entry(cpu)]).budget.status).toBe(
        "unresolved",
      );
    },
  );

  it("keeps missing charges unknown and uses only explicitly authorized budget flexibility", () => {
    expect(costs(fixture()).budget([entry(cpu)]).budget).toMatchObject({
      status: "unresolved",
      budgetAmountCents: null,
    });
    const input = fixture({ offers: [quote(cpu, 80_500)] });
    input.requirements.planning!.budgetFlexibilityCents = 1_000;
    expect(costs(input).budget([entry(cpu)]).budget).toMatchObject({
      status: "verified",
      usingFlexibility: true,
    });
  });

  it("rounds estimated taxes in integer cents and accounts for owned quantities independently", () => {
    const input = fixture({
      offers: [quote(storage, 101, { taxCents: undefined })],
      taxBasisPoints: 725,
      owned: [
        {
          part: storage,
          quantity: 1,
          incurredPerUnitCents: 103,
          replacementPerUnitCents: 200,
        },
      ],
    });
    input.requirements.planning!.includesTax = true;
    const result = costs(input).budget([entry(storage, 3)]);
    expect(result.cost).toMatchObject({
      subtotalCents: 202,
      estimatedTaxCents: 15,
      totalCents: 217,
    });
    expect(result.budget).toMatchObject({
      status: "estimated",
      ownedPriorCents: 103,
      ownedReplacementCents: 200,
    });
  });

  it("keeps explicit paid floor, ZIP, membership and quota restrictions", () => {
    const input = fixture({ offers: [quote(cpu)] });
    input.requirements.planning!.budgetFloorCents = 1_500;
    expect(costs(input).budget([entry(cpu)]).budget.status).toBe("violation");
    const prefs = {
      ...input.requirements.preferences,
      deliveryZip: "60601",
      requireFreeHomeDelivery: true,
    };
    const lookedUp = quote(cpu, 1000, { deliveryZip: "90210" });
    expect(
      reviewOffer(lookedUp, prefs, Date.parse(evaluatedAt), 1).status,
    ).toBe("shipping-review");
    expect(
      restrictPurchasing(prefs, { ...prefs, deliveryZip: "90210" }),
    ).toBeUndefined();
    const status = {
      enabled: true,
      configured: true,
      hourly: { remaining: 7 },
      monthly: { remaining: 5 },
    } as Parameters<typeof searchAllowance>[0];
    expect(searchAllowance(status, Date.parse(evaluatedAt))).toBe(2);
  });

  it("normalizes common weights, preserves competing Pareto points, and keeps absent benchmarks unavailable", () => {
    const first = search(fixture()).candidates[0];
    const cost = {
      unit: "USD cents",
      direction: "min",
      basis: "Test cost",
    } as const;
    const ram = { unit: "GiB", direction: "max", basis: "Test RAM" } as const;
    function e(value: number, capacity: number) {
      return {
        ...first,
        metrics: { cost: { ...cost, value }, ram: { ...ram, value: capacity } },
      };
    }
    const [cheap, ample, dominated] = scoreCohort(
      [e(100, 16), e(200, 32), e(200, 16)],
      optimizationContextSchema.parse(
        fixture({ objectives: { cost: 25, ram: 25, cpu: 50 } }),
      ),
    );
    expect([
      cheap.normalizedScore,
      ample.normalizedScore,
      dominated.normalizedScore,
    ]).toEqual([25, 25, 0]);
    expect([cheap.pareto, ample.pareto, dominated.pareto]).toEqual([
      true,
      true,
      false,
    ]);
    expect(cheap.unavailableObjectives).toContain("cpu");
    expect(dominates(ample.metrics, dominated.metrics, ["cost", "ram"])).toBe(
      true,
    );
    expect(dominates(cheap.metrics, cheap.metrics, ["cost", "ram"])).toBe(
      false,
    );
    expect(dominates(cheap.metrics, {}, ["cost"])).toBe(false);
  });
});
