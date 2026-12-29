import { z } from "zod";
import { settingsSchema } from "@/features/compatibility/model/context";
import { draftSchema } from "@/features/catalog/model/draft";
import { retailerDestination, safeWebUrl } from "@/lib/retailers/urls";
import { componentSchema, userPreferencesSchema } from "@/schemas/domain";
import { recordId } from "@/schemas/record-id";
import { privatePerformance } from "@/features/performance/model/private-model";
import { getAccessory } from "@/lib/hardware/accessories";

export { recordId };
const partId = z.string().min(1).max(120);
const name = z.string().trim().min(1).max(160);
const notes = z.string().trim().max(1600).default("");
export const cents = z.int().min(0).max(100_000_000);
export const units = z.int().min(1).max(100);
const instant = z.iso.datetime({ offset: true });
const condition = z.enum(["new", "used", "refurbished", "unknown"]);
const part = componentSchema.refine(
  ({ source }) => source.mode === "external" || source.mode === "user",
  "Choose real or user-entered hardware.",
);
export const safeUrl = z
  .string()
  .max(2000)
  .transform((value, ctx) => {
    const url = safeWebUrl(value);
    if (!url) {
      ctx.addIssue({ code: "custom", message: "Provide a public HTTPS URL." });
      return z.NEVER;
    }
    const retailer = retailerDestination(url.href);
    if (retailer) return retailer.url;
    url.search = "";
    url.hash = "";
    return url.href;
  });
export const buildStatus = z.enum([
  "planning",
  "watching prices",
  "purchasing",
  "assembly ready",
  "completed",
  "archived",
]);
export const inventoryStatus = z.enum([
  "available",
  "installed",
  "reserved",
  "purchased",
  "sold",
  "retired",
  "defective",
]);
export const purchaseStatus = z.enum([
  "planned",
  "ordered",
  "shipped",
  "delivered",
  "installed",
  "returned",
  "cancelled",
]);
export const alertKind = z.enum([
  "target",
  "available",
  "free-delivery",
  "refresh",
  "budget",
  "outstanding",
]);
export const eventStatus = z.enum(["unread", "acknowledged", "dismissed"]);
export const hardware = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("component"), component: part }),
    z.object({
      type: z.literal("accessory"),
      name,
      manufacturer: name.optional(),
      model: name.optional(),
      catalogId: partId.optional(),
    }),
  ])
  .refine((item) => {
    if (item.type !== "accessory" || !item.catalogId) return true;
    const part = getAccessory(item.catalogId);
    return (
      !!part &&
      part.name === item.name &&
      part.manufacturer === item.manufacturer &&
      part.model === item.model
    );
  }, "A catalog accessory must match the recorded model and manufacturer.");
export const budgetEstimate = z.object({
  componentId: partId,
  itemCents: cents,
  shippingCents: cents.nullable(),
  taxCents: cents.nullable(),
  observedAt: instant,
  source: z.literal("owner"),
});
export const buildData = z
  .object({
    name,
    description: notes,
    status: buildStatus.default("planning"),
    draft: draftSchema.refine((items) =>
      items.every(({ part }) => part.source.mode !== "demonstration"),
    ),
    settings: settingsSchema,
    evidenceVersion: name,
    estimates: z
      .array(budgetEstimate)
      .max(30)
      .default([])
      .refine(
        (rows) =>
          new Set(rows.map(({ componentId }) => componentId)).size ===
          rows.length,
      ),
  })
  .superRefine(({ draft, settings }, ctx) => {
    if (
      settings.requirements?.lockedComponentIds.some(
        (id) => !draft.some(({ part, locked }) => part.id === id && locked),
      )
    )
      ctx.addIssue({
        code: "custom",
        path: ["draft"],
        message: "Restore each locked brief component before saving.",
      });
  });
export const inventoryData = z.object({
  hardware,
  quantity: z.int().min(0).max(100),
  condition,
  status: inventoryStatus,
  acquisitionDate: z.iso.date().optional(),
  unitCostCents: cents.optional(),
  notes,
  reusable: z.boolean().default(true),
});
export const allocationData = z.object({
  buildId: recordId,
  inventoryId: recordId,
  quantity: z.int().min(0).max(100),
});
export const purchaseData = z
  .object({
    hardware,
    buildId: recordId.optional(),
    status: purchaseStatus.exclude(["returned", "cancelled"]),
    retailerId: name,
    seller: name.optional(),
    purchasedOn: z.iso.date(),
    condition,
    unitPriceCents: cents,
    shippingCents: cents.nullable(),
    taxCents: cents.nullable(),
    discountCents: cents,
    quantity: units,
    url: safeUrl.optional(),
    orderReference: z
      .string()
      .trim()
      .max(100)
      .refine(
        (reference) => !/^(?:[0-9][ -]?){13,19}$/.test(reference),
        "Use the retailer order reference without payment card details.",
      )
      .optional(),
    notes,
  })
  .refine(
    (row) =>
      row.unitPriceCents * row.quantity +
        (row.shippingCents ?? 0) +
        (row.taxCents ?? 0) >=
      row.discountCents,
    "The discount exceeds the known charges.",
  )
  .refine(
    (row) =>
      row.status === "planned" ||
      (row.shippingCents !== null && row.taxCents !== null),
    "Enter actual shipping and tax for a paid order. Use zero for waived charges.",
  );
export const adjustmentData = z.object({
  purchaseId: recordId,
  quantity: units,
  refundCents: z.int().min(0).max(10_200_000_000),
  reason: z.enum(["return", "cancellation"]),
  notes,
});
export const watchData = z
  .object({
    component: part,
    buildIds: z
      .array(recordId)
      .max(20)
      .refine((items) => new Set(items).size === items.length)
      .default([]),
    targetCents: cents.optional(),
    maxItemCents: cents.optional(),
    maxDeliveredCents: cents.optional(),
    purchaseBy: z.iso.date().optional(),
    waitAllowed: z.boolean().optional(),
    policy: userPreferencesSchema,
    urgency: z.enum(["flexible", "soon", "needed"]).default("flexible"),
    paused: z.boolean().default(false),
    notes,
  })
  .refine(
    ({ targetCents, maxItemCents }) =>
      targetCents === undefined ||
      maxItemCents === undefined ||
      targetCents <= maxItemCents,
    "The target price exceeds the maximum item price.",
  )
  .refine(
    ({ policy }) =>
      policy.allowedRetailers.some(
        (retailer) => !policy.excludedRetailers.includes(retailer),
      ),
    "Select an eligible retailer.",
  );
export const observationData = z
  .object({
    component: part,
    retailerId: name,
    seller: name.optional(),
    condition,
    currency: z.literal("USD"),
    itemCents: cents,
    shippingCents: cents.nullable(),
    taxCents: cents.optional(),
    checkedQuantity: z.int().min(1).max(16).optional(),
    observedAt: instant,
    shipping: z.enum(["unknown", "paid", "confirmed-free", "pickup-only"]),
    availability: z.enum(["in-stock", "unknown", "out-of-stock"]),
    deliveryZip: z
      .string()
      .regex(/^\d{5}$/)
      .optional(),
    marketplace: z.boolean().nullable(),
    source: z.literal("owner"),
    verification: z.enum(["owner-recorded", "owner-checked"]),
    url: safeUrl.optional(),
  })
  .refine(
    ({ shipping, shippingCents, deliveryZip, verification }) =>
      shipping === "confirmed-free"
        ? shippingCents === 0 &&
          Boolean(deliveryZip) &&
          verification === "owner-checked"
        : shipping === "paid"
          ? shippingCents !== null && shippingCents > 0
          : shippingCents === null,
    "Checked free delivery requires a destination ZIP and zero shipping.",
  );
export const alertPreferences = z
  .array(alertKind)
  .max(alertKind.options.length)
  .refine((kinds) => new Set(kinds).size === kinds.length);
export const alertData = z.object({
  kind: alertKind,
  entityId: recordId,
  message: name,
  status: eventStatus,
});
export const saved = <T extends z.ZodType>(data: T) =>
  z.object({ id: recordId, data, updatedAt: instant });
export const savedBuild = saved(buildData).extend({
  revision: z.int().positive(),
});
export const savedInventory = saved(inventoryData).extend({
  purchaseId: recordId.optional(),
});
export const savedPurchase = saved(purchaseData).extend({
  paymentStatus: purchaseStatus,
});
export const savedAdjustment = saved(adjustmentData);
export const savedWatch = saved(watchData);
export const savedObservation = saved(observationData);
export const savedAlert = saved(alertData);
export const revisionRecord = z.object({
  revision: z.int().positive(),
  data: buildData,
  updatedAt: instant,
});
export const allocationRecord = allocationData.extend({ quantity: units });

const trackingArchive = z.strictObject({
  version: z.literal(1),
  builds: z.array(savedBuild).max(200),
  revisions: z.array(revisionRecord.extend({ buildId: recordId })).max(1000),
  inventory: z.array(savedInventory).max(500),
  allocations: z.array(allocationRecord).max(1000),
  purchases: z.array(savedPurchase).max(1000),
  adjustments: z.array(savedAdjustment).max(2000),
  watches: z.array(savedWatch).max(300),
  observations: z.array(savedObservation).max(3000),
  alerts: alertPreferences,
});
export const privateArchive = z.discriminatedUnion("version", [
  trackingArchive,
  trackingArchive.extend({
    version: z.literal(2),
    performance: privatePerformance,
  }),
]);
export const mutation = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("save-build"),
    id: recordId,
    expected: z.int().positive().optional(),
    unlock: z.array(partId).max(30).optional(),
    data: buildData,
  }),
  z.object({ op: z.literal("duplicate-build"), id: recordId, newId: recordId }),
  z.object({
    op: z.literal("delete-build"),
    id: recordId,
    expected: z.int().positive(),
    confirm: z.literal(true),
  }),
  z.object({
    op: z.literal("save-inventory"),
    id: recordId,
    expected: instant.optional(),
    data: inventoryData,
  }),
  z.object({ op: z.literal("allocate"), data: allocationData }),
  z.object({
    op: z.literal("record-purchase"),
    id: recordId,
    data: purchaseData,
  }),
  z.object({
    op: z.literal("purchase-status"),
    id: recordId,
    status: purchaseStatus.exclude(["returned", "cancelled"]),
    shippingCents: cents.optional(),
    taxCents: cents.optional(),
  }),
  z.object({ op: z.literal("intake"), id: recordId }),
  z.object({
    op: z.literal("adjust-purchase"),
    id: recordId,
    data: adjustmentData,
  }),
  z.object({
    op: z.literal("save-watch"),
    id: recordId,
    expected: instant.optional(),
    data: watchData,
  }),
  z.object({
    op: z.literal("delete-watch"),
    id: recordId,
    expected: instant,
    confirm: z.literal(true),
  }),
  z.object({ op: z.literal("observe"), id: recordId, data: observationData }),
  z.object({ op: z.literal("alert-preferences"), alerts: alertPreferences }),
  z.object({ op: z.literal("evaluate-alerts") }),
  z.object({
    op: z.literal("alert-status"),
    id: recordId,
    status: eventStatus.exclude(["unread"]),
  }),
  z.object({ op: z.literal("clear-alerts"), confirm: z.literal(true) }),
  z.object({ op: z.literal("preview-import"), archive: privateArchive }),
  z.object({
    op: z.literal("import"),
    archive: privateArchive,
    confirm: z.literal(true),
  }),
]);
export type BuildData = z.output<typeof buildData>;
export type InventoryData = z.output<typeof inventoryData>;
export type PurchaseData = z.output<typeof purchaseData>;
export type WatchData = z.output<typeof watchData>;
export type Observation = z.output<typeof observationData>;
export type SavedBuild = z.output<typeof savedBuild>;
export type SavedInventory = z.output<typeof savedInventory>;
export type SavedPurchase = z.output<typeof savedPurchase>;
export type SavedAdjustment = z.output<typeof savedAdjustment>;
export type SavedWatch = z.output<typeof savedWatch>;
export type SavedObservation = z.output<typeof savedObservation>;
export type SavedAlert = z.output<typeof savedAlert>;
export type Allocation = z.output<typeof allocationRecord>;
export type Archive = z.output<typeof privateArchive>;
export type Mutation = z.output<typeof mutation>;
export const componentOf = (item: z.output<typeof hardware>) =>
  item.type === "component" ? item.component : undefined;
export const catalogHardwareId = (item: z.output<typeof hardware>) =>
  item.type === "component" ? item.component.id : item.catalogId;
export const hardwareName = (item: z.output<typeof hardware>) =>
  item.type === "component" ? item.component.name : item.name;
export const reusable = (item: InventoryData) =>
  item.reusable &&
  ["available", "reserved", "installed", "purchased"].includes(item.status);
