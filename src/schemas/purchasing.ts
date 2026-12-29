import { z } from "zod";

const text = z.string().trim().min(1).max(120);
const cents = z.int().min(0).max(1_000_000_000);
const instant = z.iso.datetime({ offset: true });
const items = z
  .array(
    z.strictObject({
      componentId: z.string().regex(/^[a-z0-9-]{1,120}$/),
      quantity: z.int().min(1).max(16),
    }),
  )
  .min(1)
  .max(12)
  .refine(
    (rows) =>
      new Set(rows.map(({ componentId }) => componentId)).size === rows.length,
    "Enter each exact component once and use its quantity for multipacks.",
  );
const sale = z.strictObject({
  id: z.uuid(),
  label: text,
  retailerId: text,
  seller: text,
  marketplace: z.boolean(),
  items,
  source: z.enum(["owner-checked", "test-fixture"]),
  sourceUrl: z
    .url({ protocol: /^https$/ })
    .refine((value) => {
      const url = new URL(value);
      return !url.username && !url.password;
    })
    .optional(),
  checkedAt: instant,
  expiresAt: instant,
  condition: z.enum(["new", "used", "refurbished"]),
  availability: z.enum(["in-stock", "out-of-stock", "unknown"]),
  homeDelivery: z.boolean(),
  zip: z
    .string()
    .regex(/^\d{5}$/)
    .optional(),
  shippingCents: cents.nullable(),
  taxCents: cents.nullable(),
  minimumOrderCents: cents.positive().optional(),
  freeThresholdCents: cents.positive().optional(),
  membership: text.optional(),
  promotionGroup: text.optional(),
});
export const purchaseOffer = z
  .discriminatedUnion("kind", [
    sale.extend({
      kind: z.literal("bundle"),
      bundlePriceCents: cents.positive(),
    }),
    sale.extend({
      kind: z.literal("cart"),
      coupon: z
        .strictObject({
          label: text,
          discountCents: cents.positive(),
          confirmed: z.boolean(),
          minimumCents: cents.optional(),
        })
        .optional(),
    }),
  ])
  .refine(
    ({ checkedAt, expiresAt }) => Date.parse(expiresAt) > Date.parse(checkedAt),
    "Expiry must be after the verification time.",
  );
export const purchasePlans = z
  .array(purchaseOffer)
  .max(8)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length);
export type PurchaseOffer = z.output<typeof purchaseOffer>;
