import { expect, it } from "vitest";
import { buildAcquisition } from "@/features/shopping/model/acquisition";
import {
  buyingAdvice,
  purchaseGroups,
  shoppingCosts,
} from "@/features/shopping/model/shopping";
import { reviewAlternatives } from "@/features/shopping/model/alternatives";
import { watchData } from "@/features/owner/model/model";
import { defaultRetailerPreferences } from "@/config/retailers";
import { curatedParts } from "@/features/catalog/model/curated";
import { editDraft } from "@/features/catalog/model/draft";
import { optimizationContextSchema } from "@/features/optimizer/model/context";
import { buildCosts } from "@/features/optimizer/model/costing";
import type { PurchaseLine } from "@/features/optimizer/model/result";
import { orderTotals, purchasePlansFor } from "@/lib/retailers/purchase-plans";
import { purchaseOffer } from "@/schemas/purchasing";
import { checkedQuote } from "../fixtures/pricing";
import { costBuild } from "@/lib/retailers/build-cost";

const at = "2026-12-29T14:00:00Z";
const now = Date.parse(at);
const prefs = {
  ...defaultRetailerPreferences,
  deliveryZip: "60601",
  requireFreeHomeDelivery: true,
};
const fromCatalog = (prefix: string) =>
  curatedParts.find(({ id }) => id.startsWith(`opendb-${prefix}`))!;
const cpu = fromCatalog("6b03b443");
const board = fromCatalog("92c363b9");
const disk = fromCatalog("eebdf290");
const parts = [
  { part: cpu, quantity: 1, locked: false },
  { part: board, quantity: 1, locked: false },
  { part: disk, quantity: 1, locked: true },
];
const records = parts
  .slice(0, 2)
  .map(({ part }) => ({ componentId: part.id, quantity: 1 }));
const sale = {
  id: "7a4e1eb7-3f39-4de2-9e87-8367f0fd0891",
  label: "Synthetic two-part package",
  retailerId: "newegg",
  seller: "Newegg",
  marketplace: false,
  condition: "new",
  availability: "in-stock",
  items: records,
  source: "owner-checked",
  checkedAt: at,
  expiresAt: "2026-12-30T00:00:00Z",
  homeDelivery: true,
  zip: "60601",
  shippingCents: 0,
  taxCents: 600,
};
const checkedBundle = purchaseOffer.parse({
  ...sale,
  kind: "bundle",
  bundlePriceCents: 21000,
});
const quote = (componentId: string, priceCents: number) =>
  checkedQuote(componentId, priceCents, at);
const individual: PurchaseLine[] = records.map(({ componentId }) => ({
  componentId,
  quantity: 1,
  purchase: 1,
  owned: 0,
  concerns: [],
  itemCents: 12000,
  shippingCents: 0,
  taxCents: 400,
  priorCents: 0,
  replacementCents: 0,
  offer: quote(componentId, 12000),
}));

it("validates exact promotion quantities, expiry and secure optional references", () => {
  expect(
    purchaseOffer.safeParse({
      ...checkedBundle,
      items: [records[0], records[0]],
    }).success,
  ).toBe(false);
  expect(
    purchaseOffer.safeParse({
      ...checkedBundle,
      sourceUrl: "https://user:secret@example.com/",
    }).success,
  ).toBe(false);
  expect(
    purchaseOffer.safeParse({ ...checkedBundle, expiresAt: at }).success,
  ).toBe(false);
  const fixture = { ...checkedBundle, source: "test-fixture" as const };
  expect(
    purchasePlansFor(individual, [fixture], prefs, now, () => undefined)
      .choices,
  ).toHaveLength(1);
  expect(
    purchasePlansFor(individual, [fixture], prefs, now, () => undefined, true)
      .choices,
  ).toHaveLength(2);
});

it("selects the compatible exact bundle without charging for the owned SSD and keeps strict budgets", () => {
  const parsed = optimizationContextSchema.parse({
    draft: parts,
    components: parts.map(({ part }) => part),
    owned: [{ part: disk, quantity: 1 }],
    requirements: {
      budgetCents: 22000,
      workload: "development",
      operatingSystem: "linux",
      notes: "Synthetic bundle fixture",
      lockedComponentIds: [disk.id],
      preferences: prefs,
      planning: {
        includesShipping: true,
        includesTax: true,
        budgetCeilingExclusive: true,
      },
    },
    offers: individual.map(({ offer }) => ({ offer })),
    options: { purchasePlans: [checkedBundle] },
    evaluatedAt: at,
  });
  const cost = buildCosts(parsed);
  expect(cost.partFloor(cpu.id, 1)).toBe(0);
  const result = cost.budget(parts);
  expect(result.orders?.map(({ id }) => id)).toEqual([checkedBundle.id]);
  expect(result.budget.budgetAmountCents).toBe(21600);
  expect(
    result.purchases.find(({ componentId }) => componentId === disk.id),
  ).toMatchObject({ purchase: 0, itemCents: 0 });
  const strict = buildCosts({
    ...parsed,
    requirements: { ...parsed.requirements, budgetCents: 21600 },
  }).budget(parts);
  expect(strict.budget.status).toBe("violation");
  const duplicate = purchasePlansFor(
    [{ ...individual[0], purchase: 0, owned: 1 }, individual[1]],
    [checkedBundle],
    prefs,
    now,
    () => undefined,
  );
  expect(duplicate.choices).toHaveLength(1);
  expect(duplicate.rejected[0]).toMatch(/exact quantities/);
});

it("requires exact same-seller cart lines, applies a confirmed coupon once and tests shipping after discount", () => {
  const cart = purchaseOffer.parse({
    ...sale,
    kind: "cart",
    shippingCents: null,
    taxCents: null,
    freeThresholdCents: 20000,
    coupon: {
      label: "Checked synthetic coupon",
      discountCents: 2000,
      confirmed: true,
      minimumCents: 23000,
    },
  });
  const joined = purchasePlansFor(
    individual,
    [cart],
    prefs,
    now,
    (line) => line,
  );
  expect(joined.choices[1]).toMatchObject({ orderCount: 1 });
  expect(orderTotals(joined.choices[1])).toEqual({
    items: 22000,
    shipping: 0,
    tax: null,
    delivered: 22000,
    total: null,
  });
  const strict = { ...cart, freeThresholdCents: 23000 };
  expect(
    purchasePlansFor(individual, [strict], prefs, now, (line) => line).choices,
  ).toHaveLength(1);
  expect(
    purchasePlansFor(
      individual,
      [strict],
      { ...prefs, requireFreeHomeDelivery: false },
      now,
      (line) => line,
    ).choices[1].orders[0].shippingCents,
  ).toBeNull();
  expect(
    purchasePlansFor(individual, [cart], prefs, now, (line) => ({
      ...line,
      offer: { ...line.offer!, seller: "Other seller" },
    })).choices,
  ).toHaveLength(1);
  expect(
    purchasePlansFor(
      individual,
      [{ ...cart, retailerId: "micro-center" }],
      prefs,
      now,
      (line) => line,
    ).choices,
  ).toHaveLength(1);
  expect(
    purchasePlansFor(
      individual,
      [cart],
      prefs,
      Date.parse(cart.expiresAt),
      (line) => line,
    ).choices,
  ).toHaveLength(1);
  const overlap = purchasePlansFor(
    individual,
    [cart, checkedBundle],
    prefs,
    now,
    (line) => line,
  );
  expect(overlap.choices.every(({ orders }) => orders.length <= 1)).toBe(true);
});

it("protects a purchased row from direct edits and rejects a stale exact replacement target", () => {
  const acquired = new Set([cpu.id]);
  const substitute = fromCatalog("4dcfffec");
  expect(
    editDraft(parts, { type: "add", part: substitute }, acquired).error,
  ).toMatch(/active purchase/);
  expect(
    editDraft(parts, { type: "toggle-lock", id: cpu.id }, acquired).error,
  ).toMatch(/active purchase/);
  expect(editDraft(parts, { type: "remove", id: cpu.id }, acquired).draft).toBe(
    parts,
  );
  expect(
    editDraft(parts, { type: "replace", id: "old-processor", part: substitute })
      .error,
  ).toMatch(/no longer selected/);
});

it("replaces only the targeted memory kit and drive while retaining the other quantities", () => {
  const ramA = fromCatalog("912ddf9f");
  const ramB = fromCatalog("df44f9e3");
  const ramC = fromCatalog("03c5a567");
  const drives = curatedParts
    .filter(({ kind, id }) => kind === "storage" && id !== disk.id)
    .slice(0, 2);
  const draft = [
    { part: ramA, quantity: 2, locked: false },
    { part: ramB, quantity: 1, locked: true },
    { part: disk, quantity: 2, locked: false },
    { part: drives[0], quantity: 1, locked: true },
  ];
  const updatedRam = editDraft(draft, {
    type: "replace",
    id: ramA.id,
    part: ramC,
  });
  const updatedDrive = editDraft(updatedRam.draft, {
    type: "replace",
    id: disk.id,
    part: drives[1],
  });
  expect(updatedRam.error).toBeUndefined();
  expect(updatedDrive.error).toBeUndefined();
  expect(
    updatedDrive.draft.map(({ part, quantity, locked }) => [
      part.id,
      quantity,
      locked,
    ]),
  ).toEqual([
    [ramC.id, 2, false],
    [ramB.id, 1, true],
    [drives[1].id, 2, false],
    [drives[0].id, 1, true],
  ]);
});

it("keeps independently quoted marketplace sellers and unknown shipping separate", () => {
  const choices = purchaseGroups({
    lines: [
      {
        ...individual[0],
        shippingCents: null,
        offer: {
          ...individual[0].offer!,
          seller: "Seller A",
          marketplace: true,
        },
      },
      {
        ...individual[1],
        offer: {
          ...individual[1].offer!,
          seller: "Seller B",
          marketplace: true,
        },
      },
    ],
    orders: [],
    orderCount: 2,
  });
  expect(
    choices.map(({ seller, shipping, total }) => ({ seller, shipping, total })),
  ).toEqual([
    { seller: "Seller A", shipping: null, total: null },
    { seller: "Seller B", shipping: 0, total: 12400 },
  ]);
});

it("uses the selected offer's checked quantity and never promises a delivered watch target with unknown shipping", () => {
  const acquisition = buildAcquisition(
    [{ part: cpu, quantity: 1, locked: false }],
    {},
    undefined,
  );
  const unknown = {
    ...quote(cpu.id, 12000),
    shippingCents: null,
    shippingStatus: "unknown" as const,
  };
  const watch = watchData.parse({
    component: cpu,
    policy: prefs,
    targetCents: 12500,
    maxDeliveredCents: 13000,
  });
  expect(
    buyingAdvice(
      acquisition.rows[0],
      unknown,
      watch,
      prefs,
      now,
      false,
      13000,
      true,
    ),
  ).toMatchObject({
    acquisition: "Requires verification",
    delivered: null,
  });
  const known = quote(cpu.id, 12000);
  expect(
    buyingAdvice(
      acquisition.rows[0],
      known,
      watch,
      prefs,
      now,
      false,
      12000,
      true,
    ).advice,
  ).toMatch(/exceed/);
});

it("does not propose priced alternatives without comparable evidence or for a protected part", () => {
  const other = fromCatalog("ff4b4766");
  const context = { draft: [{ part: cpu, quantity: 1, locked: false }] };
  const input = {
    context,
    selected: cpu,
    candidates: [other],
    offers: [],
    prefs,
    records: [],
    owned: new Map([[other.id, 1]]),
    now,
  };
  expect(reviewAlternatives({ ...input, criterion: "cheaper" })).toEqual([]);
  expect(
    reviewAlternatives({
      ...input,
      context: { draft: [{ part: cpu, quantity: 1, locked: true }] },
      criterion: "reuse",
    }),
  ).toEqual([]);
  expect(context.draft[0].part).toBe(cpu);
});

it("uses the same checked per-unit costs in the builder, optimizer and shopping plan", () => {
  const draft = parts.slice(0, 2);
  const offers = draft.map(({ part }, index) => quote(part.id, 12099 + index));
  const requirements = {
    budgetCents: 30000,
    operatingSystem: "either",
    workload: "general",
    notes: "Compare the same checked prices",
    lockedComponentIds: [],
    preferences: prefs,
  } as const;
  const settings = {
    options: {},
    userEvidence: [],
    requirements: { ...requirements, lockedComponentIds: [] },
  };
  const context = optimizationContextSchema.parse({
    ...settings,
    components: draft.map(({ part }) => part),
    draft,
    owned: [],
    offers: offers.map((offer) => ({ offer })),
    evaluatedAt: at,
  });
  const manual = costBuild(draft, offers, prefs, 30000, null, now);
  const acquisition = buildAcquisition(draft, {}, undefined, undefined);
  const optimizer = orderTotals(
    buildCosts(context).purchasePlans(draft).choices[0],
  );
  const shopping = orderTotals(
    shoppingCosts(draft, settings, acquisition, offers, prefs, now).choices[0],
  );
  expect(shopping).toEqual(optimizer);
  expect(manual.total).toBe(24999);
  expect(shopping).toMatchObject({
    items: manual.subtotal,
    shipping: manual.shipping,
    tax: manual.tax,
  });
});
