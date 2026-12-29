import { expect, it } from "vitest";
import { demonstrationInput } from "@/features/optimizer/demo";
import { defaultRetailerPreferences } from "@/config/retailers";
import { optimizerParts } from "@/features/catalog/model/optimizer-pool";
import {
  benchmarkBasis,
  improvement,
  measuredEfficiency,
  ratePerDollar,
} from "@/features/performance/model/comparison";
import {
  blenderManifest,
  publicBenchmarks,
} from "@/features/performance/model/dataset";
import {
  breakEven,
  energyProfile,
  estimateEnergy,
  ownershipCost,
  wallPower,
} from "@/features/performance/model/energy";
import { hardwareMatcher } from "@/features/performance/model/identity";
import { aggregate } from "@/features/performance/model/statistics";
import { optimizationContextSchema } from "@/features/optimizer/model/context";
import { optimizationEngine } from "@/features/optimizer/model/engine";
import {
  benchmarkPriorities,
  eligibleBenchmarks,
} from "@/features/optimizer/model/performance";
import { benchmarkSchema } from "@/schemas/domain";
import manifest from "../../data/benchmarks/blender-2026-12-28.json";
import data from "../../public/benchmark-data/blender.json";

const published = publicBenchmarks.parse(data);
const at = "2026-12-28T23:00:00Z";

it("validates reviewed licensing and stable, unique aggregate identifiers", () => {
  expect(blenderManifest.parse(manifest).license).toBe("CC0-1.0");
  expect(
    blenderManifest.safeParse({ ...manifest, license: "public" }).success,
  ).toBe(false);
  expect(new Set(published.map(({ evidence }) => evidence?.id)).size).toBe(
    published.length,
  );
  expect(
    publicBenchmarks.safeParse([
      {
        ...published[0],
        source: { ...published[0].source, mode: "user" },
      },
    ]).success,
  ).toBe(false);
  expect(
    benchmarkSchema.safeParse({ ...published[0], score: -1 }).success,
  ).toBe(false);
});

it("keeps mobile identities and omitted graphics memory variants from matching the desktop pool", () => {
  const match = hardwareMatcher(optimizerParts);
  expect(match("NVIDIA GeForce RTX 4060 Laptop GPU", "OPTIX")).toBe(
    "ambiguous",
  );
  expect(match("NVIDIA GeForce RTX 4060 Ti", "OPTIX")).toBe("ambiguous");
  expect(match("NVIDIA GeForce RTX 3060", "OPTIX")).toBe("ambiguous");
  expect(match("NVIDIA GeForce RTX 4060", "OPTIX")).toMatchObject({
    identity: { platform: "desktop", vramGiB: 8, scope: "processor-family" },
  });
  expect(match("AMD Ryzen 5 5600 6-Core Processor", "CPU", 12)).toMatchObject({
    identity: { kind: "cpu" },
  });
  expect(match("AMD Ryzen 5 5600 6-Core Processor", "CPU", 6)).toBe(
    "ambiguous",
  );
  expect(match("Intel Core i7-10750H CPU @ 2.60GHz", "CPU", 12)).toBe(
    "unmatched",
  );
});

it("uses quartiles and sample variance while retaining high and low observations", () => {
  const values = aggregate([1, 2, 3, 4, 30]);
  expect(values).toMatchObject({
    count: 5,
    median: 3,
    q1: 2,
    q3: 4,
    min: 1,
    max: 30,
    mean: 8,
  });
  expect(values.standardDeviation).toBeCloseTo(12.349, 2);
  expect(() => aggregate([2, Number.POSITIVE_INFINITY])).toThrow();
});

it("calculates directional comparisons and excludes mismatched configurations", () => {
  const first = published.find(
    ({ evidence }) => evidence?.identity.kind === "cpu",
  )!;
  const upgraded = { ...first, score: first.score * 1.5 };
  expect(improvement(first, upgraded)?.percentage).toBeCloseTo(50);
  const protocol = { ...first.evidence!.protocol, direction: "min" as const };
  const low = {
    ...first,
    score: 20,
    unit: "seconds",
    evidence: { ...first.evidence!, protocol },
  };
  const fast = { ...low, score: 10 };
  expect(improvement(low, fast)).toMatchObject({
    kind: "time-reduction",
    percentage: 50,
    factor: 2,
  });
  expect(improvement(low, { ...fast, version: "4.4.0" })).toBeUndefined();
  expect(improvement(low, { ...fast, score: 0 })).toBeUndefined();
  expect(ratePerDollar(low, 0)).toBeUndefined();
  expect(ratePerDollar(fast, 100)).toBeCloseTo(0.1);
  expect(measuredEfficiency(first)).toBeUndefined();
  expect(
    benchmarkBasis({
      ...first,
      evidence: {
        ...first.evidence!,
        identity: {
          ...first.evidence!.identity,
          kind: "gpu",
          platform: "mobile",
        },
      },
    }),
  ).toBeUndefined();
});

it("admits only the selected workload and narrows search using comparable cohort evidence", () => {
  const input = optimizationContextSchema.parse({
    components: optimizerParts,
    benchmarks: published,
    evaluatedAt: at,
    draft: [],
    requirements: {
      budgetCents: 80000,
      workload: "development",
      operatingSystem: "linux",
      notes: "Workstation",
      lockedComponentIds: [],
      preferences: defaultRetailerPreferences,
    },
    options: {
      os: { family: "linux", distribution: "Ubuntu", version: "24.04" },
    },
  });
  expect(eligibleBenchmarks(input)).toEqual([]);
  const rendering = { ...input, benchmarkWorkload: "rendering" as const };
  expect(
    eligibleBenchmarks(rendering).every(
      ({ evidence }) => evidence?.protocol.osVersion === "Ubuntu 24.04",
    ),
  ).toBe(true);
  expect(benchmarkPriorities(rendering).size).toBeGreaterThan(3);
  expect(
    benchmarkPriorities({
      ...rendering,
      options: { os: { family: "windows", version: "11" } },
    }).size,
  ).toBe(0);
});

it("uses reviewed rendering evidence during bounded search while retaining unmeasured alternatives", () => {
  const { requirements, evaluatedAt } = demonstrationInput();
  const fixture = {
    components: optimizerParts,
    benchmarkWorkload: "rendering" as const,
    requirements: { ...requirements, operatingSystem: "linux" as const },
    draft: [],
    options: {},
    userEvidence: [],
    evaluatedAt,
  };
  const without = optimizationEngine.optimize(fixture, { now: () => 0 });
  const withEvidence = optimizationEngine.optimize(
    { ...fixture, benchmarks: published },
    { now: () => 0 },
  );
  expect(without.diagnostics.benchmarkCoverage?.completedWithEvidence).toBe(0);
  const count =
    withEvidence.diagnostics.benchmarkCoverage!.completedWithEvidence;
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(withEvidence.diagnostics.provisional);
  expect(withEvidence.diagnostics.limits).toContain("beam");
  expect(
    withEvidence.candidates.every(
      ({ eligibility }) => eligibility === "provisional",
    ),
  ).toBe(true);
}, 20_000);

it("uses measured wall power directly and propagates DC efficiency bounds", () => {
  expect(wallPower({ kind: "measured-ac", watts: 200 })).toEqual({
    low: 200,
    high: 200,
  });
  expect(
    wallPower({
      kind: "estimated-dc",
      watts: { low: 120, high: 160 },
      lowEfficiency: 0.8,
      highEfficiency: 0.96,
    }),
  ).toEqual({ low: 125, high: 200 });
  const assumptions = {
    scope: "system",
    yearDays: 365,
    activeDays: 250,
    rateCentsPerKwh: 20,
    modes: [
      {
        mode: "development",
        activeHours: 8,
        power: { kind: "measured-ac", watts: 100 },
      },
      {
        mode: "sleep",
        activeHours: 16,
        inactiveHours: 24,
        power: { kind: "measured-ac", watts: 2 },
      },
    ],
  } as const;
  const input = energyProfile.parse(assumptions);
  const result = estimateEnergy(input);
  expect(result.annualKwh!.low).toBeCloseTo(213.52);
  expect(result.monthlyKwh!.low).toBeCloseTo(213.52 / 12);
  expect(result.monthlyCostCents).toEqual({ low: 356, high: 356 });
  expect(result.annualCostCents).toEqual({ low: 4270, high: 4270 });
  expect(
    energyProfile.safeParse({
      ...input,
      modes: [{ ...input.modes[0], activeHours: 10 }, input.modes[1]],
    }).success,
  ).toBe(false);
  expect(
    energyProfile.safeParse({
      ...input,
      scope: "workstation",
      includeAccessories: true,
    }).success,
  ).toBe(false);
  expect(
    estimateEnergy({
      ...input,
      modes: [{ ...input.modes[0], power: undefined }, input.modes[1]],
    }).annualKwh,
  ).toBeUndefined();
});

it("separates historic spending, computes ownership projections, and refuses unjustified break-even", () => {
  const energy = (watts: number) =>
    estimateEnergy({
      scope: "system",
      activeDays: 365,
      rateCentsPerKwh: 20,
      modes: [
        {
          mode: "development",
          activeHours: 10,
          power: { kind: "measured-ac", watts },
        },
      ],
    });
  const base = ownershipCost(
    {
      acquisitionCents: 0,
      shippingCents: 0,
      taxCents: 0,
      years: 3,
      actualPriorCents: 50000,
    },
    energy(200),
  );
  const next = ownershipCost(
    { acquisitionCents: 70000, shippingCents: 0, taxCents: 0, years: 3 },
    energy(100),
  );
  expect(base.forward).toEqual({ low: 43800, high: 43800 });
  expect(base.historical).toEqual({ low: 93800, high: 93800 });
  expect(breakEven(base, next)?.earliestYears).toBeCloseTo(70000 / 7300);
  const unknown = ownershipCost(
    { acquisitionCents: 10000, years: 3 },
    energy(100),
  );
  expect(unknown.forward).toBeUndefined();
  expect(breakEven(base, unknown)).toBeUndefined();
  expect(breakEven(next, base)).toBeUndefined();
});
