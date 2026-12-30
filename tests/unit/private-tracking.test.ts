import { expect, it } from "vitest";
import {
  acquiredAccessories,
  buildAcquisition,
} from "@/features/shopping/model/acquisition";
import { getAccessory } from "@/lib/hardware/accessories";
import { defaultRetailerPreferences } from "@/config/retailers";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { optimizerParts } from "@/features/catalog/model/optimizer-pool";
import { buildBudget } from "@/features/owner/model/accounting";
import {
  evaluateLiveOffer,
  evaluatePoint,
  priceSeriesKey,
  seriesStats,
  type PricePoint,
} from "@/features/owner/model/history";
import {
  buildData,
  watchData,
  purchaseData,
  privateArchive,
} from "@/features/owner/model/model";
import { retailerResultSchema } from "@/schemas/retailer";

const id = "2187df73-846d-42d5-afa0-f3bba47dd649";
const at = "2026-12-28T20:00:00Z";
const part = optimizerParts.find(({ kind }) => kind === "cpu")!;
const policy = {
  ...defaultRetailerPreferences,
  requireFreeHomeDelivery: true,
  deliveryZip: "60601",
};

it("keeps price gaps explicit, applies a strict spending ceiling, and never charges a reused unit twice", () => {
  const data = buildData.parse({
    name: "Workstation",
    evidenceVersion: compatibilityEngine.evidenceVersion,
    settings: {
      requirements: {
        budgetCents: 10000,
        operatingSystem: "linux",
        workload: "development",
        notes: "Synthetic test budget",
        lockedComponentIds: [],
        planning: { budgetCeilingExclusive: true },
        preferences: policy,
      },
    },
    draft: [{ part, quantity: 1, locked: false }],
  });
  const build = { id, revision: 1, data, updatedAt: at };
  const purchase = purchaseData.parse({
    hardware: { type: "component", component: part },
    quantity: 1,
    retailerId: "newegg",
    status: "planned",
    unitPriceCents: 10000,
    purchasedOn: at.slice(0, 10),
    shippingCents: null,
    taxCents: null,
    discountCents: 0,
    condition: "new",
    buildId: id,
  });
  const budget = buildBudget(build, {
    purchases: [
      { id, paymentStatus: "planned", data: purchase, updatedAt: at },
    ],
    inventory: [],
    allocations: [],
    adjustments: [],
  });
  expect(budget).toMatchObject({
    spentCents: 0,
    excessCents: 1,
    projectedCents: null,
    unpriced: 1,
  });
  expect(
    purchaseData.safeParse({ ...purchase, status: "ordered" }).success,
  ).toBe(false);
  expect(
    buildBudget(build, {
      purchases: [],
      adjustments: [],
      allocations: [{ buildId: id, inventoryId: id, quantity: 1 }],
      inventory: [
        {
          id,
          updatedAt: at,
          data: {
            hardware: { type: "component", component: part },
            quantity: 1,
            condition: "used",
            status: "available",
            notes: "",
            reusable: true,
          },
        },
      ],
    }),
  ).toMatchObject({ spentCents: 0, projectedCents: 0, completePercent: 100 });
});

it("compares only a consistent series, honors ZIP and stock, and keeps expired provider rows separate", () => {
  const watch = watchData.parse({
    component: part,
    targetCents: 11000,
    policy,
  });
  const first: PricePoint = {
    id,
    retailerId: "newegg",
    seller: "Retailer",
    condition: "new",
    marketplace: false,
    source: "owner",
    availability: "in-stock",
    observedAt: at,
    itemCents: 10000,
    shippingCents: 0,
    shipping: "confirmed-free",
    deliveryZip: "60601",
  };
  const different = {
    ...first,
    id: "other",
    condition: "used",
    itemCents: 5000,
  };
  const historic = {
    ...first,
    id: "older",
    observedAt: "2026-12-01T20:00:00Z",
    itemCents: 12000,
  };
  expect(
    seriesStats(
      [first, different, historic],
      Date.parse(at),
      30,
      priceSeriesKey(first),
    ),
  ).toMatchObject({ count: 2, median: 11000, lowest: 10000 });
  expect(
    evaluatePoint(watch, { ...first, deliveryZip: "90210" }, Date.parse(at)),
  ).toBe("Shipping verification required");
  expect(
    evaluatePoint(
      watch,
      { ...first, availability: "out-of-stock" },
      Date.parse(at),
    ),
  ).toBe("Not currently available");
  expect(evaluatePoint(watch, first, Date.parse(at))).toBe("Meets target");
  const live = retailerResultSchema.parse({
    id,
    componentId: part.id,
    retailerId: "newegg",
    title: part.name,
    priceCents: 10000,
    currency: "USD",
    marketplace: false,
    condition: "new",
    availability: "in-stock",
    homeDelivery: true,
    shippingCents: 0,
    shippingStatus: "confirmed-free",
    deliveryZip: "60601",
    match: { status: "exact", evidence: [] },
    source: {
      mode: "external",
      provider: "synthetic",
      reference: "quote",
      retrievedAt: "2026-12-26T20:00:00Z",
      expiresAt: "2026-12-27T20:00:00Z",
    },
  });
  expect(evaluateLiveOffer(watch, live, Date.parse(at))).toBe(
    "Price refresh needed",
  );
  expect(
    privateArchive.safeParse({
      version: 1,
      builds: [],
      revisions: [],
      inventory: [],
      allocations: [],
      purchases: [],
      adjustments: [],
      watches: [],
      observations: [],
      alerts: [],
      providerQuotes: [live],
    }).success,
  ).toBe(false);
});

it("counts delivered intake once and releases returned accessory units into the shopping budget", () => {
  const accessory = getAccessory("wacom-ack45719z")!;
  const purchase = purchaseData.parse({
    hardware: {
      type: "accessory",
      name: accessory.name,
      manufacturer: accessory.manufacturer,
      model: accessory.model,
      catalogId: accessory.id,
    },
    quantity: 2,
    retailerId: "newegg",
    status: "delivered",
    buildId: id,
    unitPriceCents: 3800,
    shippingCents: 0,
    taxCents: 400,
    condition: "new",
    purchasedOn: "2026-12-28",
    discountCents: 0,
  });
  const acquisition = buildAcquisition(
    [],
    { accessories: [{ id: accessory.id, quantity: 2, owned: 0 }] },
    id,
    {
      purchases: [
        { id, data: purchase, paymentStatus: "delivered", updatedAt: at },
      ],
      adjustments: [
        {
          id: "return",
          updatedAt: at,
          data: {
            purchaseId: id,
            quantity: 1,
            refundCents: 4000,
            reason: "return",
            notes: "",
          },
        },
      ],
      allocations: [{ buildId: id, inventoryId: "intake", quantity: 1 }],
      inventory: [
        {
          id: "intake",
          purchaseId: id,
          updatedAt: at,
          data: {
            hardware: purchase.hardware,
            quantity: 1,
            status: "available",
            condition: "new",
            reusable: true,
            notes: "",
          },
        },
      ],
    },
  );
  expect(acquisition.spentCents).toBe(4000);
  expect(acquisition.rows[0]).toMatchObject({
    owned: 0,
    purchased: 1,
    received: 1,
    remaining: 1,
    returned: 1,
  });
  expect(acquiredAccessories(acquisition)).toEqual({ [accessory.id]: 1 });
});
