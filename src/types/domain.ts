import type { z } from "zod";
import type * as schemas from "@/schemas/domain";

export type Source = z.infer<typeof schemas.sourceSchema>;
export type Component = z.infer<typeof schemas.componentSchema>;
export type Processor = z.infer<typeof schemas.processorSchema>;
export type GraphicsCard = z.infer<typeof schemas.graphicsCardSchema>;
export type Motherboard = z.infer<typeof schemas.motherboardSchema>;
export type Memory = z.infer<typeof schemas.memorySchema>;
export type Storage = z.infer<typeof schemas.storageSchema>;
export type PowerSupply = z.infer<typeof schemas.powerSupplySchema>;
export type Case = z.infer<typeof schemas.caseSchema>;
export type Cooling = z.infer<typeof schemas.coolingSchema>;
export type Retailer = z.infer<typeof schemas.retailerSchema>;
export type RetailerOffer = z.infer<typeof schemas.retailerOfferSchema>;
export type PriceHistory = z.infer<typeof schemas.priceHistorySchema>;
export type Benchmark = z.infer<typeof schemas.benchmarkSchema>;
export type BuildConfiguration = z.infer<
  typeof schemas.buildConfigurationSchema
>;
export type BuildRequirements = z.infer<typeof schemas.buildRequirementsSchema>;
export type CompatibilityResult = z.infer<
  typeof schemas.compatibilityResultSchema
>;
export type OptimizationResult = z.infer<
  typeof schemas.optimizationResultSchema
>;
export type CostEstimate = z.infer<typeof schemas.costEstimateSchema>;
export type UserPreferences = z.infer<typeof schemas.userPreferencesSchema>;
export type HardwareInventory = z.infer<typeof schemas.hardwareInventorySchema>;
export type PurchaseRecord = z.infer<typeof schemas.purchaseRecordSchema>;
export type ProviderUsage = z.infer<typeof schemas.providerUsageSchema>;
