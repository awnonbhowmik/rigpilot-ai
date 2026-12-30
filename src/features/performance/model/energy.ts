import { z } from "zod";

const watts = z.number().finite().min(0).max(20000);
const dayHours = z.number().finite().min(0).max(24);
const cents = z.int().nonnegative().max(1_000_000_000);
export const interval = z
  .object({ low: watts, high: watts })
  .refine(({ low, high }) => high >= low);
const efficiency = z.number().finite().positive().max(1);
export const powerModes = z.enum([
  "standby",
  "sleep",
  "idle",
  "web",
  "office",
  "development",
  "gaming",
  "rendering",
  "machine-learning",
  "high-load",
]);
export const usageRow = z.object({
  mode: powerModes,
  activeHours: dayHours,
  inactiveHours: dayHours.default(0),
  power: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("measured-ac"), watts }),
      z.object({ kind: z.literal("estimated-ac"), watts: interval }),
      z
        .object({
          kind: z.literal("estimated-dc"),
          watts: interval,
          lowEfficiency: efficiency,
          highEfficiency: efficiency,
        })
        .refine(
          ({ lowEfficiency, highEfficiency }) =>
            highEfficiency >= lowEfficiency,
        ),
    ])
    .optional(),
  monitors: interval.optional(),
  peripherals: interval.optional(),
});
export const energyProfile = z
  .object({
    scope: z.enum(["system", "workstation"]),
    includeAccessories: z.boolean().default(false),
    rateCentsPerKwh: z.number().finite().nonnegative().max(10_000).optional(),
    yearDays: z.union([z.literal(365), z.literal(366)]).default(365),
    activeDays: z.int().min(0).max(366),
    modes: z.array(usageRow).min(1).max(10),
  })
  .superRefine((profile, context) => {
    if (profile.activeDays > profile.yearDays)
      context.addIssue({
        code: "custom",
        path: ["activeDays"],
        message: "Active days exceed the selected year.",
      });
    if (
      new Set(profile.modes.map(({ mode }) => mode)).size !==
      profile.modes.length
    )
      context.addIssue({
        code: "custom",
        path: ["modes"],
        message: "Enter each operating mode once.",
      });
    for (const field of ["activeHours", "inactiveHours"] as const)
      if (profile.modes.reduce((hours, row) => hours + row[field], 0) > 24)
        context.addIssue({
          code: "custom",
          path: ["modes"],
          message: `The ${field === "activeHours" ? "active" : "inactive"} schedule exceeds 24 hours.`,
        });
    if (
      profile.scope === "workstation" &&
      (profile.includeAccessories ||
        profile.modes.some(
          ({ monitors, peripherals }) => monitors || peripherals,
        ))
    )
      context.addIssue({
        code: "custom",
        path: ["scope"],
        message: "Whole-workstation readings already include accessories.",
      });
  });
export type EnergyProfile = z.output<typeof energyProfile>;
type Range = { low: number; high: number };
const scale = (range: Range, factor: number): Range => ({
  low: range.low * factor,
  high: range.high * factor,
});
const sum = (left: Range, right: Range): Range => ({
  low: left.low + right.low,
  high: left.high + right.high,
});
const zero = { low: 0, high: 0 };
const currency = ({ low, high }: Range) => ({
  low: Math.round(low),
  high: Math.round(high),
});

export function wallPower(
  power: NonNullable<z.output<typeof usageRow>["power"]>,
): Range {
  if (power.kind === "measured-ac")
    return { low: power.watts, high: power.watts };
  if (power.kind === "estimated-ac") return power.watts;
  return {
    low: power.watts.low / power.highEfficiency,
    high: power.watts.high / power.lowEfficiency,
  };
}

export function estimateEnergy(input: z.input<typeof energyProfile>) {
  const profile = energyProfile.parse(input);
  const unknown = new Set<string>();
  const periods = (["activeHours", "inactiveHours"] as const).map((field) => {
    let energy = zero;
    let hours = 0;
    let complete = true;
    const annualDays =
      field === "activeHours"
        ? profile.activeDays
        : profile.yearDays - profile.activeDays;
    for (const row of profile.modes) {
      hours += row[field];
      if (!row[field]) continue;
      if (!row.power) {
        if (annualDays) unknown.add(row.mode);
        complete = false;
        continue;
      }
      let watts = wallPower(row.power);
      if (profile.includeAccessories)
        watts = sum(watts, sum(row.monitors ?? zero, row.peripherals ?? zero));
      energy = sum(energy, scale(watts, row[field] / 1000));
    }
    return { hours, energy, annualDays, complete, unmodeled: 24 - hours };
  });
  const annualKnownKwh = periods.reduce(
    (total, row) => sum(total, scale(row.energy, row.annualDays)),
    zero,
  );
  const modeledHours = periods.reduce(
    (total, row) => total + row.hours * row.annualDays,
    0,
  );
  const annualKwh = unknown.size || !modeledHours ? undefined : annualKnownKwh;
  const annualRawCost =
    annualKwh && profile.rateCentsPerKwh !== undefined
      ? scale(annualKwh, profile.rateCentsPerKwh)
      : undefined;
  const day = periods[0];
  return {
    activeDayKwh: day.complete ? day.energy : undefined,
    activeDayCostCents:
      day.complete && profile.rateCentsPerKwh !== undefined
        ? currency(scale(day.energy, profile.rateCentsPerKwh))
        : undefined,
    annualKwh,
    monthlyKwh: annualKwh && scale(annualKwh, 1 / 12),
    annualKnownKwh,
    averageModeledWatts:
      annualKwh && modeledHours
        ? scale(annualKwh, 1000 / modeledHours)
        : undefined,
    annualRawCost,
    annualCostCents: annualRawCost && currency(annualRawCost),
    monthlyCostCents: annualRawCost && currency(scale(annualRawCost, 1 / 12)),
    unmodeledActiveHours: periods[0].unmodeled,
    unmodeledInactiveHours: periods[1].unmodeled,
    unknownModes: [...unknown],
    includesAccessories:
      profile.scope === "workstation" || profile.includeAccessories,
    estimated: profile.modes.some(
      (row) =>
        row.power?.kind.startsWith("estimated") ||
        Boolean(row.monitors || row.peripherals),
    ),
  };
}

export const ownershipAssumptions = z.object({
  years: z.number().min(0.25).max(30).finite(),
  acquisitionCents: cents.optional(),
  shippingCents: cents.optional(),
  taxCents: cents.optional(),
  upgradeCents: cents.default(0),
  actualPriorCents: cents.optional(),
  maintenanceYearCents: cents.default(0),
  replacementCents: cents.default(0),
  resaleCents: cents.default(0),
});
export type OwnershipAssumptions = z.output<typeof ownershipAssumptions>;
export function ownershipCost(
  input: z.input<typeof ownershipAssumptions>,
  energy: ReturnType<typeof estimateEnergy>,
) {
  const cost = ownershipAssumptions.parse(input);
  const acquisition = [
    cost.acquisitionCents,
    cost.shippingCents,
    cost.taxCents,
  ].some((value) => value === undefined)
    ? undefined
    : (cost.acquisitionCents ?? 0) +
      (cost.shippingCents ?? 0) +
      (cost.taxCents ?? 0) +
      cost.upgradeCents;
  const annualRunning =
    energy.annualRawCost &&
    sum(energy.annualRawCost, {
      low: cost.maintenanceYearCents,
      high: cost.maintenanceYearCents,
    });
  const projectedElectricity =
    energy.annualRawCost && currency(scale(energy.annualRawCost, cost.years));
  const fixed =
    acquisition === undefined
      ? undefined
      : acquisition + cost.replacementCents - cost.resaleCents;
  const forward =
    annualRunning && fixed !== undefined
      ? currency(
          sum(scale(annualRunning, cost.years), { low: fixed, high: fixed }),
        )
      : undefined;
  const prior = cost.actualPriorCents;
  return {
    acquisition,
    annualRunning,
    projectedElectricity,
    forward,
    historical:
      forward && prior !== undefined
        ? sum(forward, { low: prior, high: prior })
        : undefined,
  };
}

export function breakEven(
  baseline: ReturnType<typeof ownershipCost>,
  candidate: ReturnType<typeof ownershipCost>,
) {
  if (
    baseline.acquisition === undefined ||
    candidate.acquisition === undefined ||
    !baseline.annualRunning ||
    !candidate.annualRunning
  )
    return;
  const upfront = candidate.acquisition - baseline.acquisition;
  const savingsLow = baseline.annualRunning.low - candidate.annualRunning.high;
  const savingsHigh = baseline.annualRunning.high - candidate.annualRunning.low;
  if (upfront <= 0 || savingsLow <= 0) return;
  return {
    earliestYears: upfront / savingsHigh,
    latestYears: upfront / savingsLow,
  };
}
