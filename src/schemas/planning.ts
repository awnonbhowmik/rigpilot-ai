import { z } from "zod";

export const requirementImportance = z.enum([
  "required",
  "preferred",
  "optional",
]);
export const objectives = {
  cpu: "CPU performance",
  gpu: "GPU performance",
  ram: "RAM capacity",
  storage: "Storage capacity",
  energy: "Energy efficiency",
  upgrade: "Upgrade potential",
  quiet: "Quiet operation",
  compact: "Physical compactness",
  cost: "Purchase cost",
  ownership: "Long-term ownership cost",
} as const;
export const objective = z.enum(
  Object.keys(objectives) as [
    keyof typeof objectives,
    ...(keyof typeof objectives)[],
  ],
);
export const objectiveWeights = z.partialRecord(
  objective,
  z.int().min(0).max(100),
);
export const acquisitionTiming = z.enum(["now", "flexible", "wait-for-sale"]);
export const requirementOrigin = z.enum([
  "explicit",
  "derived",
  "ai",
  "assumed",
  "confirmed",
  "edited",
  "unresolved",
]);
const weightTotal = (values: z.infer<typeof objectiveWeights>) =>
  Object.values(values).reduce((total, value) => total + value, 0);

export function normalizeObjectives(values: z.infer<typeof objectiveWeights>) {
  const validated = objectiveWeights.parse(values);
  const total = weightTotal(validated);
  if (!total) return {};
  // The largest remainders receive the leftover whole percentage points.
  const entries = objective.options.flatMap((key, index) => {
    const weight = validated[key];
    if (!weight) return [];
    const share = (weight * 100) / total;
    return [{ key, index, whole: Math.floor(share), remainder: share % 1 }];
  });
  let unassigned = 100 - entries.reduce((sum, entry) => sum + entry.whole, 0);
  const ordered = entries
    .slice()
    .sort(
      (left, right) =>
        right.remainder - left.remainder || left.index - right.index,
    );
  for (const entry of ordered) {
    if (!unassigned) break;
    entry.whole++;
    unassigned--;
  }
  return Object.fromEntries(entries.map(({ key, whole }) => [key, whole]));
}

export const planningSchema = z.object({
  spendingTargetCents: z.int().positive().max(1_000_000_000_000).optional(),
  budgetFloorCents: z.int().positive().max(1_000_000_000_000).optional(),
  budgetFlexibilityCents: z.int().nonnegative().max(100_000_000).optional(),
  budgetCeilingExclusive: z.boolean().optional(),
  includesShipping: z.boolean().optional(),
  includesTax: z.boolean().optional(),
  ownedComponentIds: z.array(z.string().min(1).max(120)).max(30).optional(),
  minCpuCores: z.int().min(1).max(128).optional(),
  cpuVendor: z.enum(["AMD", "Intel"]).optional(),
  cpuPlatform: z.enum(["AM4", "AM5", "LGA1700", "LGA1851"]).optional(),
  ddr: z.enum(["DDR4", "DDR5"]).optional(),
  storageInterface: z.enum(["SATA", "NVMe", "SAS"]).optional(),
  gpuVendor: z.enum(["NVIDIA", "AMD", "Intel"]).optional(),
  gpuAcceleration: z.boolean().optional(),
  caseFormFactor: z.enum(["ATX", "mATX", "Mini-ITX", "E-ATX"]).optional(),
  caseOrSmaller: z.boolean().optional(),
  maxCaseDimensionsMm: z
    .object({
      width: z.int().min(1).max(5000).optional(),
      height: z.int().min(1).max(5000).optional(),
      depth: z.int().min(1).max(5000).optional(),
    })
    .optional(),
  usbDataPorts: z.int().min(1).max(16).optional(),
  cooling: z.enum(["air", "liquid"]).optional(),
  timing: acquisitionTiming.optional(),
  objectives: objectiveWeights.optional(),
  priorities: z.record(z.string().max(40), requirementImportance).optional(),
  provenance: z
    .array(
      z.object({
        key: z.string().min(1).max(40),
        origin: requirementOrigin,
        phrase: z.string().max(240).optional(),
        value: z
          .union([
            z.string().max(120),
            z.number(),
            z.boolean(),
            z.array(z.string().max(120)).max(30),
          ])
          .optional(),
        importance: requirementImportance.optional(),
        confirmed: z.literal(true).optional(),
      }),
    )
    .max(70)
    .optional(),
});
