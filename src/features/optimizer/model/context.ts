import { z } from "zod";
import { contextSchema } from "@/features/compatibility/model/context";
import { quantityLimit } from "@/features/catalog/model/draft";
import {
  benchmarkSchema,
  buildRequirementsSchema,
  centsSchema,
  componentSchema,
  recommendationProfile,
  workloadSchema,
} from "@/schemas/domain";
import {
  energyProfile,
  ownershipAssumptions,
} from "@/features/performance/model/energy";
import { objectiveWeights } from "@/schemas/planning";
import { retailerResultSchema } from "@/schemas/retailer";

export const optimizationLimits = z.object({
  perCategory: z.int().min(1).max(28).default(12),
  beam: z.int().min(1).max(90).default(24),
  iterations: z.int().min(8).max(12_000).default(2_400),
  completed: z.int().min(1).max(150).default(72),
  milliseconds: z.int().min(20).max(10_000).default(3_500),
});
const stock = z
  .object({
    part: componentSchema,
    quantity: z.int().min(1).max(16),
    incurredPerUnitCents: centsSchema.optional(),
    replacementPerUnitCents: centsSchema.optional(),
  })
  .refine(({ part, quantity }) => quantity <= quantityLimit(part.kind));
export const optimizerOfferSchema = z.object({
  offer: retailerResultSchema,
  confirmedMatch: z.boolean().default(false),
  availableQuantity: z.int().min(1).max(16).optional(),
});
export const optimizationContextSchema = contextSchema.extend({
  requirements: buildRequirementsSchema,
  owned: z
    .array(stock)
    .max(30)
    .default([])
    .refine(
      (items) =>
        new Set(items.map(({ part }) => part.id)).size === items.length,
    ),
  acquiredAccessories: z
    .record(z.string().max(120), z.int().min(1).max(16))
    .optional(),
  components: z.array(componentSchema).max(400),
  offers: z.array(optimizerOfferSchema).max(600).default([]),
  benchmarks: z.array(benchmarkSchema).max(600).default([]),
  benchmarkWorkload: workloadSchema.optional(),
  profiles: z
    .array(recommendationProfile)
    .min(1)
    .max(3)
    .refine((items) => new Set(items).size === items.length)
    .default(["economical", "balanced", "maximum-performance"]),
  ownershipInputs: z
    .array(
      z.object({
        key: z.string().min(1).max(4000),
        energy: energyProfile,
        costs: ownershipAssumptions,
      }),
    )
    .max(25)
    .default([]),
  objectives: objectiveWeights.optional(),
  evaluatedAt: z.iso.datetime({ offset: true }),
  taxBasisPoints: z.int().min(0).max(3_000).optional(),
  limits: optimizationLimits.default(optimizationLimits.parse({})),
});
export type OptimizationInput = z.input<typeof optimizationContextSchema>;
export type OptimizationContext = z.output<typeof optimizationContextSchema>;
export type OptimizerOffer = z.output<typeof optimizerOfferSchema>;

export function resolvedOptions(context: OptimizationContext) {
  const { options, requirements } = context;
  const p = requirements.planning;
  const caseDimensions = p?.maxCaseDimensionsMm;
  return {
    ...options,
    minCpuCores:
      options.minCpuCores ??
      (p?.minCpuCores
        ? {
            value: p.minCpuCores,
            importance: p.priorities?.cores ?? ("required" as const),
          }
        : undefined),
    minUsbDataPorts:
      options.minUsbDataPorts ??
      (p?.usbDataPorts
        ? {
            value: p.usbDataPorts,
            importance: p.priorities?.usb ?? ("required" as const),
          }
        : undefined),
    caseFormFactor:
      options.caseFormFactor ??
      (p?.caseFormFactor
        ? {
            value: p.caseFormFactor,
            orSmaller: p.caseOrSmaller ?? false,
            importance: p.priorities?.case ?? ("preferred" as const),
          }
        : undefined),
    maxCaseDimensionsMm:
      options.maxCaseDimensionsMm ??
      (caseDimensions
        ? Object.fromEntries(
            (["width", "height", "depth"] as const).flatMap((axis) =>
              caseDimensions[axis] === undefined
                ? []
                : [
                    [
                      axis,
                      {
                        value: caseDimensions[axis],
                        importance: p?.priorities?.[axis] ?? "required",
                      },
                    ],
                  ],
            ),
          )
        : undefined),
  };
}
