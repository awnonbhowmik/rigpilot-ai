import { z } from "zod";
import { detailedResultSchema } from "@/features/compatibility/model/result";
import { draftSchema } from "@/features/catalog/model/draft";
import { costEstimateSchema, optimizationResultSchema } from "@/schemas/domain";
import { objective, objectiveWeights } from "@/schemas/planning";
import { retailerResultSchema } from "@/schemas/retailer";

const cents = z.int().nonnegative();
const reason = z.string().min(1).max(600);
export const offerClass = z.enum([
  "eligible",
  "shipping-review",
  "availability-review",
  "user-entered",
  "expired",
  "ineligible",
]);
export const purchaseLine = z.object({
  componentId: z.string(),
  quantity: z.int().positive(),
  owned: z.int().nonnegative(),
  purchase: z.int().nonnegative(),
  offer: retailerResultSchema.optional(),
  orderId: z.uuid().optional(),
  offerClass: offerClass.optional(),
  concerns: z.array(reason),
  itemCents: cents.nullable(),
  shippingCents: cents.nullable(),
  taxCents: cents.nullable(),
  priorCents: cents.nullable(),
  replacementCents: cents.nullable(),
});
export const budgetResult = z.object({
  status: z.enum(["verified", "estimated", "unresolved", "violation"]),
  ceilingCents: cents,
  lowerTargetCents: cents.optional(),
  authorizedCeilingCents: cents,
  exclusive: z.boolean(),
  pricedSubtotalCents: cents,
  knownShippingCents: cents,
  budgetAmountCents: cents.nullable(),
  knownLowerBoundCents: cents,
  knownDeliveredCents: cents.nullable(),
  ownedPriorCents: cents.nullable(),
  ownedReplacementCents: cents.nullable(),
  usingFlexibility: z.boolean(),
  reasons: z.array(reason),
});
const objectiveMetric = z.object({
  value: z.number().finite(),
  unit: z.string(),
  direction: z.enum(["min", "max"]),
  basis: z.string(),
  cohortKey: z.string().optional(),
});
const preferenceFinding = z.object({
  label: z.string(),
  status: z.enum(["met", "unmet", "unresolved"]),
  priority: z.enum(["preferred", "optional"]),
});
const baseCandidate = optimizationResultSchema.shape.candidates.element;
export const optimizedBuildSchema = baseCandidate
  .omit({ objectives: true })
  .extend({
    key: z.string().min(1).max(4000),
    label: z.string(),
    eligibility: z.enum(["verified", "provisional"]),
    draft: draftSchema,
    cost: costEstimateSchema.extend({
      subtotalCents: cents,
      shippingCents: cents.nullable(),
      estimatedTaxCents: cents.nullable(),
      totalCents: cents.nullable(),
    }),
    compatibility: detailedResultSchema,
    budget: budgetResult,
    purchases: z.array(purchaseLine),
    orders: z
      .array(
        z.object({
          id: z.uuid(),
          label: z.string(),
          kind: z.enum(["bundle", "cart"]),
          retailerId: z.string(),
          seller: z.string(),
          items: z.array(
            z.object({ componentId: z.string(), quantity: z.int().positive() }),
          ),
          itemCents: cents,
          shippingCents: cents.nullable(),
          taxCents: cents.nullable(),
          discountCents: cents,
          source: z.enum(["owner-checked", "test-fixture"]),
          note: reason,
        }),
      )
      .optional(),
    metrics: z.partialRecord(objective, objectiveMetric),
    performance: z
      .array(
        z.object({
          metric: z.enum(["cpu", "gpu"]),
          identity: z.string(),
          source: z.string(),
          basis: z.string(),
          samples: z.int().positive(),
          scope: z.string(),
          itemValue: z.number().nonnegative().optional(),
          deliveredValue: z.number().nonnegative().optional(),
        }),
      )
      .max(2)
      .optional(),
    reuseUnits: z.int().nonnegative().optional(),
    ownershipProjection: z
      .object({
        monthlyElectricity: z.object({
          low: z.int().nonnegative(),
          high: z.int().nonnegative(),
        }),
        forwardCost: z.object({ low: z.int(), high: z.int() }).optional(),
        years: z.number().positive(),
      })
      .optional(),
    facts: z.object({
      ramGiB: z.number().optional(),
      storageGB: z.number().optional(),
      vramGiB: z.number().optional(),
      cpuCores: z.number().optional(),
      displays: z.number().optional(),
      documentedDisplays: z.number().optional(),
      estimatedWatts: z.number().optional(),
      caseLitres: z.number().optional(),
      spareDimms: z.number().optional(),
    }),
    preferences: z.array(preferenceFinding),
    normalizedScore: z.number().nullable(),
    supportedWeights: objectiveWeights,
    pareto: z.boolean().nullable(),
    comparableObjectives: z.array(objective),
    unavailableObjectives: z.array(objective),
    explanation: reason,
    unresolved: z.array(reason),
    accessories: z.array(reason),
    illustrative: z.boolean(),
  });
const kind = z.enum([
  "cpu",
  "motherboard",
  "memory",
  "gpu",
  "storage",
  "psu",
  "case",
  "cooling",
]);
const limit = z.enum([
  "catalog",
  "combinations",
  "beam",
  "iterations",
  "completed",
  "time",
]);
export const detailedOptimizationSchema = optimizationResultSchema.extend({
  candidates: z.array(optimizedBuildSchema).max(3),
  evidenceVersion: z.string(),
  diagnostics: z.object({
    considered: z.int(),
    checked: z.int(),
    pruned: z.int(),
    completed: z.int(),
    verified: z.int(),
    provisional: z.int(),
    benchmarkCoverage: z
      .object({
        workload: z.string(),
        cpu: z.int(),
        gpu: z.int(),
        completedWithEvidence: z.int(),
      })
      .optional(),
    pool: z.partialRecord(kind, z.int().nonnegative()),
    limits: z.array(limit),
    elapsedMs: z.number().nonnegative(),
    status: z.enum(["found", "infeasible-in-pool", "not-found-within-limits"]),
    reasons: z.array(
      z.object({
        code: z.string(),
        description: reason,
        count: z.int().positive(),
      }),
    ),
    suggestions: z.array(reason),
    budgetLowerBoundCents: cents,
  }),
});
export type DetailedOptimization = z.infer<typeof detailedOptimizationSchema>;
export type OptimizedBuild = z.infer<typeof optimizedBuildSchema>;
export type OfferClass = z.infer<typeof offerClass>;
export type PurchaseLine = z.infer<typeof purchaseLine>;
export type Metric = z.infer<typeof objectiveMetric>;
export type PreferenceFinding = z.infer<typeof preferenceFinding>;
export type SearchLimit = z.infer<typeof limit>;
