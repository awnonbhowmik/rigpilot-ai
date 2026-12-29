import { z } from "zod";
import { catalogIdSchema } from "./catalog";
import {
  centsSchema,
  offerCondition,
  retailerOfferSchema,
  userPreferencesSchema,
} from "./domain";

export const shippingStatusSchema = z.enum([
  "confirmed-free",
  "conditional-free",
  "paid",
  "unknown",
  "pickup-only",
  "unavailable",
]);
export const productMatchSchema = z.object({
  status: z.enum(["exact", "probable", "ambiguous", "rejected"]),
  evidence: z.array(z.string().max(180)).max(12),
});
const displayText = z.string().trim().min(1).max(160);
export const retailerResultSchema = retailerOfferSchema.extend({
  title: displayText,
  shippingStatus: shippingStatusSchema,
  shippingNote: z.string().max(180).optional(),
  quotedShippingCents: centsSchema.optional(),
  minimumOrderCents: centsSchema.optional(),
  deliveryEstimate: z.string().max(100).optional(),
  originalPriceCents: centsSchema.optional(),
  discountCents: centsSchema.optional(),
  taxCents: centsSchema.optional(),
  checkedQuantity: z.int().min(1).max(16).optional(),
  quotedTaxCents: centsSchema.optional(),
  quotedTotalCents: centsSchema.optional(),
  match: productMatchSchema,
});

export const lookupSchema = z
  .object({
    componentId: catalogIdSchema,
    preferences: userPreferencesSchema,
    maxPriceCents: centsSchema.optional(),
    refresh: z.boolean().default(false),
    includeShippingReview: z.boolean().default(false),
  })
  .strict();
export const ownerSettingsSchema = z
  .object({
    enabled: z.boolean(),
    cacheSeconds: z.int().min(0).max(900),
    preferences: userPreferencesSchema,
  })
  .strict();
export const localOfferSchema = z
  .object({
    componentId: catalogIdSchema,
    retailer: displayText,
    url: z.string().trim().max(2000).optional(),
    seller: displayText.optional(),
    priceCents: centsSchema.positive(),
    shippingCents: centsSchema.nullable(),
    deliveryZip: z
      .string()
      .regex(/^\d{5}$/)
      .optional(),
    homeDelivery: z.boolean().default(false),
    marketplace: z.boolean().nullable().default(null),
    condition: offerCondition,
    availability: retailerOfferSchema.shape.availability,
    checkedAt: z.union([z.iso.date(), z.iso.datetime({ offset: true })]),
    taxCents: centsSchema.optional(),
    checkedQuantity: z.int().min(1).max(16).optional(),
    exactProduct: z.boolean().optional(),
    checkedFreeDelivery: z.boolean().optional(),
  })
  .strict();
export const offerSelectionSchema = z
  .object({
    ticket: z.string().min(1).max(10000),
    acceptProbable: z.boolean().default(false),
  })
  .strict();
export const removeOfferSchema = z
  .object({ componentId: catalogIdSchema })
  .strict();

export type RetailerResult = z.infer<typeof retailerResultSchema>;
export type ShippingStatus = z.infer<typeof shippingStatusSchema>;
export type Lookup = z.infer<typeof lookupSchema>;
export type LocalOffer = z.infer<typeof localOfferSchema>;
export type ProductMatch = z.infer<typeof productMatchSchema>;
export type OwnerSettingsUpdate = z.infer<typeof ownerSettingsSchema>;
