import { measurement } from "./benchmark-evidence";
import { z } from "zod";
import { planningSchema } from "./planning";

const id = z.string().trim().min(1).max(120);
const label = z.string().trim().min(1).max(160);
const positiveInteger = z.int().positive();
const nonnegativeInteger = z.int().nonnegative();
const quantity = z.int().positive().max(100);
const dateTime = z.iso.datetime({ offset: true });
export const centsSchema = z.int().min(0).max(1_000_000_000_000);
export const formFactor = z.enum(["ATX", "mATX", "Mini-ITX", "E-ATX"]);
export const memoryGeneration = z.enum(["DDR4", "DDR5"]);
const httpsUrl = z.url({ protocol: /^https$/ });
const dimensions = z.object({
  lengthMm: z.number().positive().optional(),
  widthMm: z.number().positive().optional(),
  heightMm: z.number().positive().optional(),
});
export const sourceSchema = z.object({
  provider: id,
  reference: id,
  retrievedAt: dateTime,
  expiresAt: dateTime.optional(),
  verifiedAt: dateTime.optional(),
  revision: id.optional(),
  license: id.optional(),
  url: httpsUrl.optional(),
  mode: z.enum(["demonstration", "external", "user"]),
});
export const productImageSchema = z.object({
  path: z
    .string()
    .regex(
      /^\/(?:hardware-images(?:\/(?:exact|ai|renders\/[a-z-]+))?|catalog-data\/images)\/[a-z0-9-]+\.(webp|avif|png|jpg)$/,
    ),
  thumbnailPath: z
    .string()
    .regex(
      /^\/(?:hardware-images(?:\/(?:exact|ai|renders\/[a-z-]+))?|catalog-data\/images)\/[a-z0-9-]+-thumb\.webp$/,
    )
    .optional(),
  alt: label,
  width: z.int().positive().max(3000),
  height: z.int().positive().max(3000),
  source: httpsUrl,
  license: label,
  credit: label,
});
const componentBase = z.object({
  id,
  name: label,
  manufacturer: label.optional(),
  model: label.optional(),
  modelNumbers: z.array(label).max(16).optional(),
  gtins: z
    .array(z.string().regex(/^\d{8,14}$/))
    .max(16)
    .optional(),
  releaseYear: z.int().min(1970).max(2100).optional(),
  productUrl: httpsUrl.optional(),
  productImage: productImageSchema.optional(),
  source: sourceSchema,
});
export const processorSchema = componentBase.extend({
  kind: z.literal("cpu"),
  socket: label.optional(),
  cores: positiveInteger.optional(),
  threads: positiveInteger.optional(),
  thermalDesignWatts: positiveInteger.optional(),
  integratedGraphics: z.boolean().optional(),
  graphicsModel: label.optional(),
  architecture: label.optional(),
  baseClockGhz: z.number().positive().optional(),
  boostClockGhz: z.number().positive().optional(),
  supportedMemory: z.array(memoryGeneration).optional(),
  memoryMaxGiB: positiveInteger.optional(),
  memoryChannels: positiveInteger.optional(),
  ecc: z.boolean().optional(),
});
export const graphicsCardSchema = componentBase.extend({
  kind: z.literal("gpu"),
  memoryGiB: positiveInteger.optional(),
  memoryType: label.optional(),
  graphicsProcessor: label.optional(),
  gpuManufacturer: label.optional(),
  pcieInterface: label.optional(),
  dimensions: dimensions.optional(),
  lengthMm: z.number().positive().optional(),
  slotsWide: z.number().positive().optional(),
  boardPowerWatts: positiveInteger.optional(),
  cuda: z.boolean().optional(),
  ports: z.array(label).optional(),
  powerConnectors: z.array(label).optional(),
  maxDisplays: positiveInteger.optional(),
});
export const motherboardSchema = componentBase.extend({
  kind: z.literal("motherboard"),
  socket: label.optional(),
  chipset: label.optional(),
  biosVersion: label.optional(),
  memoryGeneration: memoryGeneration.optional(),
  maxMemoryGiB: positiveInteger.optional(),
  memorySlots: positiveInteger.optional(),
  formFactor: formFactor.optional(),
  m2Slots: nonnegativeInteger.optional(),
  pcieSlots: nonnegativeInteger.optional(),
  displayPortAltMode: z.boolean().optional(),
  memorySpeedsMtps: z.array(positiveInteger).optional(),
  m2Interfaces: z.array(label).optional(),
  pcieInterfaces: z.array(label).optional(),
  sataPorts: nonnegativeInteger.optional(),
  networking: z.array(label).optional(),
  usbPorts: z.array(label).optional(),
  biosFlashback: z.boolean().optional(),
  ecc: z.boolean().optional(),
});
export const memorySchema = componentBase.extend({
  kind: z.literal("memory"),
  generation: memoryGeneration.optional(),
  capacityGiB: positiveInteger.optional(),
  moduleCount: positiveInteger.optional(),
  speedMtps: positiveInteger.optional(),
  formFactor: label.optional(),
  casLatency: positiveInteger.optional(),
  ecc: z.boolean().optional(),
  registered: z.boolean().optional(),
  dimmHeightMm: z.number().positive().optional(),
  voltage: z.number().positive().optional(),
  profiles: z.array(label).optional(),
});
export const storageSchema = componentBase.extend({
  kind: z.literal("storage"),
  capacityGB: positiveInteger.optional(),
  storageType: z.enum(["SSD", "HDD"]).optional(),
  interfaceDetail: label.optional(),
  rpm: positiveInteger.optional(),
  interface: z.enum(["SATA", "NVMe", "SAS"]).optional(),
  formFactor: label.optional(),
});
export const powerSupplySchema = componentBase.extend({
  kind: z.literal("psu"),
  capacityWatts: positiveInteger.optional(),
  formFactor: label.optional(),
  connectors: z.array(label).optional(),
  efficiencyCertification: label.optional(),
  modularity: label.optional(),
  lengthMm: z.number().positive().optional(),
});
export const caseSchema = componentBase.extend({
  kind: z.literal("case"),
  supportedMotherboardSizes: z.array(formFactor).optional(),
  maxGpuLengthMm: z.number().positive().optional(),
  maxGpuSlots: z.number().positive().optional(),
  maxCoolerHeightMm: z.number().positive().optional(),
  formFactor: label.optional(),
  dimensions: dimensions.optional(),
  psuFormFactors: z.array(label).optional(),
  maxPsuLengthMm: z.number().positive().optional(),
  frontUsbPorts: z.array(label).optional(),
});
export const coolingSchema = componentBase.extend({
  kind: z.literal("cooling"),
  supportedSockets: z.array(label).optional(),
  heightMm: z.number().positive().optional(),
  radiatorLengthMm: z.number().positive().optional(),
  liquidCooled: z.boolean().optional(),
  fanCount: positiveInteger.optional(),
  fanSizeMm: z.number().positive().optional(),
});
export const componentSchema = z.discriminatedUnion("kind", [
  processorSchema,
  graphicsCardSchema,
  motherboardSchema,
  memorySchema,
  storageSchema,
  powerSupplySchema,
  caseSchema,
  coolingSchema,
]);
export const retailerSchema = z.object({ id, name: label });
export const offerCondition = z.enum(["new", "used", "refurbished", "unknown"]);
const ownedCondition = z.enum(["new", "used", "refurbished"]);
export const retailerOfferSchema = z.object({
  id,
  componentId: id,
  retailerId: id,
  seller: label.optional(),
  marketplace: z.boolean().nullable(),
  condition: offerCondition,
  priceCents: centsSchema,
  currency: z.literal("USD"),
  shippingCents: centsSchema.nullable(),
  membership: label.optional(),
  deliveryZip: z
    .string()
    .regex(/^\d{5}$/)
    .optional(),
  homeDelivery: z.boolean().nullable(),
  availability: z.enum(["in-stock", "out-of-stock", "unknown"]),
  url: httpsUrl.optional(),
  source: sourceSchema,
});
export const priceHistorySchema = z.object({
  componentId: id,
  retailerId: id,
  currency: z.literal("USD"),
  priceCents: centsSchema,
  shippingCents: centsSchema.nullable(),
  condition: offerCondition,
  observedAt: dateTime,
  source: sourceSchema,
});
export const benchmarkSchema = z
  .object({
    componentId: id,
    suite: label,
    version: label,
    workload: label,
    score: z.number().nonnegative(),
    unit: label,
    source: sourceSchema,
    evidence: measurement.optional(),
  })
  .refine(
    ({ score, evidence }) =>
      !evidence || score === evidence.distribution.median,
  );
export const userPreferencesSchema = z.object({
  allowedRetailers: z.array(id).min(1).max(40),
  excludedRetailers: z.array(id).max(40),
  conditions: z.array(offerCondition).min(1).max(4),
  requireFreeHomeDelivery: z.boolean(),
  deliveryZip: z
    .string()
    .regex(/^\d{5}$/)
    .optional(),
  allowMarketplace: z.boolean(),
  maxShippingCents: centsSchema.optional(),
  memberships: z.array(label).max(20),
});
const status = z.enum([
  "verified",
  "incompatible",
  "warning",
  "insufficient-information",
]);
export const compatibilityResultSchema = z.object({
  overall: status,
  checks: z.array(
    z.object({
      rule: id,
      status,
      summary: z.string().min(1).max(400),
      sources: z.array(sourceSchema),
    }),
  ),
});
export const workloadSchema = z.enum([
  "gaming",
  "development",
  "linux",
  "machine-learning",
  "office",
  "nas",
  "general",
  "productivity",
  "analytics",
  "virtualization",
  "video-editing",
  "rendering",
  "streaming",
  "scientific",
]);
export const buildRequirementsSchema = z.object({
  budgetCents: centsSchema.positive(),
  workload: workloadSchema,
  secondaryWorkloads: z.array(workloadSchema).max(12).optional(),
  planning: planningSchema.optional(),
  notes: z.string().trim().min(1).max(1500),
  operatingSystem: z.enum(["windows", "linux", "either"]),
  minimums: z
    .object({
      ramGiB: positiveInteger.optional(),
      storageGB: positiveInteger.optional(),
      monitors: positiveInteger.optional(),
      cuda: z.boolean().optional(),
    })
    .optional(),
  lockedComponentIds: z.array(id).max(80),
  preferences: userPreferencesSchema,
});
export const buildConfigurationSchema = z.object({
  id,
  name: label,
  requirements: buildRequirementsSchema,
  parts: z
    .array(
      z.object({
        componentId: id,
        offerId: id.optional(),
        quantity,
        locked: z.boolean(),
      }),
    )
    .max(80),
  updatedAt: dateTime,
});
export const costEstimateSchema = z.object({
  currency: z.literal("USD"),
  subtotalCents: centsSchema,
  shippingCents: centsSchema.nullable(),
  estimatedTaxCents: centsSchema.nullable(),
  totalCents: centsSchema.nullable(),
});
export const recommendationProfile = z.enum([
  "economical",
  "balanced",
  "maximum-performance",
  "energy-efficient",
  "upgrade-focused",
]);
export const optimizationResultSchema = z.object({
  candidates: z.array(
    z.object({
      profile: recommendationProfile,
      build: buildConfigurationSchema,
      cost: costEstimateSchema,
      compatibility: compatibilityResultSchema,
      objectives: z.object({
        cpuPerformance: z.number().optional(),
        gpuPerformance: z.number().optional(),
        ramGiB: positiveInteger.optional(),
        storageGB: positiveInteger.optional(),
        estimatedWatts: positiveInteger.optional(),
        upgradePotential: z.number().optional(),
        performancePerDollar: z.number().optional(),
        estimatedOwnershipCostCents: centsSchema.optional(),
      }),
    }),
  ),
  unresolvedConstraints: z.array(z.string().min(1).max(400)),
});
export const hardwareInventorySchema = z.object({
  id,
  componentId: id,
  quantity,
  condition: ownedCondition,
  purchased: z.boolean(),
  lockedForBuild: z.boolean(),
});
export const purchaseRecordSchema = z.object({
  id,
  componentId: id,
  retailerId: id,
  quantity,
  purchasedAt: dateTime,
  cost: costEstimateSchema,
});
export const providerUsageSchema = z.object({
  provider: id,
  periodStartsAt: dateTime,
  periodEndsAt: dateTime,
  requests: nonnegativeInteger,
  requestLimit: nonnegativeInteger,
});
