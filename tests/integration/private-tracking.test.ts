import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { localAdmin } from "../../scripts/database/catalog";
import { defaultRetailerPreferences } from "@/config/retailers";
import { parseRequirements } from "@/lib/ai/deterministic";
import { confirmBrief, reconciledReview } from "@/lib/ai/reconciliation";
import { workstationExample } from "@/lib/ai/requirements";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { optimizerParts } from "@/features/catalog/model/optimizer-pool";
import { optimizationEngine } from "@/features/optimizer/model/engine";
import {
  buildBudget,
  optimizationStock,
  purchaseBalance,
} from "@/features/owner/model/accounting";
import {
  evaluatePoint,
  pointsFor,
  priceSeriesKey,
  seriesStats,
} from "@/features/owner/model/history";
import { mutation, observationData } from "@/features/owner/model/model";
import {
  buildHistory,
  exportArchive,
  trackingMutation,
  workspace,
} from "@/lib/database/tracking/store";

const now = "2026-12-28T15:10:00.000Z";
const owner = "90001";
let pg: PGlite;
const db = () => localAdmin(pg);
const change = (input: unknown) =>
  trackingMutation(db(), owner, mutation.parse(input), now);
const body = (part: (typeof optimizerParts)[number]) => ({
  type: "component",
  component: part,
});
beforeAll(async () => {
  pg = await PGlite.create();
  await migrate(drizzle(pg), { migrationsFolder: "drizzle" });
  await pg.query("INSERT INTO authorized_owner (github_id) VALUES ($1)", [
    owner,
  ]);
}, 20_000);
afterAll(async () => pg?.close());

it("persists the Ubuntu workstation through revisions, reservations, purchases, alerts and a second reader", async () => {
  const original = { options: {}, userEvidence: [] };
  const rows = Object.values(
    reconciledReview(parseRequirements(workstationExample), original, [])
      .fields,
  ).map(({ row }) => row);
  const brief = confirmBrief({
    previous: original,
    rows,
    draft: [],
    preferences: defaultRetailerPreferences,
    notes: workstationExample,
    weights: {},
  });
  const settings = brief.settings!;
  const first = optimizationEngine.optimize(
    {
      ...settings,
      requirements: settings.requirements!,
      evaluatedAt: now,
      components: optimizerParts,
      draft: [],
    },
    { now: () => 0 },
  );
  const candidate = first.candidates[0];
  expect(candidate.eligibility).toBe("provisional");
  const draft = candidate.draft.map((entry) => ({
    ...entry,
    locked: entry.part.kind === "motherboard",
  }));
  const buildId = randomUUID();
  const data = {
    name: "Ubuntu workstation",
    status: "planning",
    description: "",
    settings,
    draft,
    evidenceVersion: compatibilityEngine.evidenceVersion,
  };
  await change({ op: "save-build", id: buildId, data });
  const rivalId = randomUUID();
  await change({ op: "duplicate-build", id: buildId, newId: rivalId });

  const storage = draft.find(({ part }) => part.kind === "storage")!.part;
  const inventoryId = randomUUID();
  await change({
    op: "save-inventory",
    id: inventoryId,
    data: {
      hardware: body(storage),
      quantity: 1,
      condition: "used",
      status: "available",
      unitCostCents: 6700,
    },
  });
  await change({ op: "allocate", data: { inventoryId, buildId, quantity: 1 } });
  await expect(
    change({
      op: "allocate",
      data: { inventoryId, buildId: rivalId, quantity: 1 },
    }),
  ).rejects.toThrow("unavailable");
  const pooled = await workspace(db(), owner);
  const { owned } = optimizationStock(
    pooled.builds.find(({ id }) => id === buildId),
    pooled,
    [{ id: inventoryId, quantity: 1 }],
  );
  const next = optimizationEngine.optimize(
    {
      ...settings,
      requirements: settings.requirements!,
      evaluatedAt: now,
      components: optimizerParts,
      draft,
      owned,
    },
    { now: () => 0 },
  );
  expect(
    next.candidates[0].purchases.find(
      ({ componentId }) => componentId === storage.id,
    ),
  ).toMatchObject({ owned: 1, priorCents: 6700 });
  await change({
    op: "save-build",
    id: buildId,
    expected: 1,
    data: { ...data, draft: next.candidates[0].draft },
  });
  await expect(
    change({ op: "save-build", id: buildId, expected: 1, data }),
  ).rejects.toThrow("another session");
  await expect(
    change({
      op: "save-build",
      id: buildId,
      expected: 2,
      data: {
        ...data,
        draft: next.candidates[0].draft.filter(
          ({ part }) => part.kind !== "motherboard",
        ),
      },
    }),
  ).rejects.toThrow("locked");

  const watched = next.candidates[0].draft.filter(({ part }) =>
    ["cpu", "gpu", "motherboard", "memory"].includes(part.kind),
  );
  for (const { part } of watched)
    await change({
      op: "save-watch",
      id: randomUUID(),
      data: {
        component: part,
        buildIds: [buildId],
        targetCents: 15000,
        policy: {
          ...defaultRetailerPreferences,
          requireFreeHomeDelivery: true,
          deliveryZip: "60007",
        },
      },
    });
  const cpu = watched.find(({ part }) => part.kind === "cpu")!.part;
  const watch = (await workspace(db(), owner)).watches.find(
    ({ data }) => data.component.id === cpu.id,
  )!;
  expect(watch.data.policy.excludedRetailers).toContain("micro-center");
  const observed = {
    component: cpu,
    retailerId: "newegg",
    seller: "Newegg",
    condition: "new",
    currency: "USD",
    itemCents: 12999,
    shippingCents: 0,
    observedAt: now,
    shipping: "confirmed-free",
    deliveryZip: "60007",
    availability: "in-stock",
    marketplace: false,
    source: "owner",
    verification: "owner-checked",
  };
  await change({ op: "observe", id: randomUUID(), data: observed });
  expect(
    observationData.safeParse({ ...observed, source: "serpapi" }).success,
  ).toBe(false);
  const afterQuotes = await workspace(db(), owner);
  const points = pointsFor(watch.data, afterQuotes.observations, []);
  expect(evaluatePoint(watch.data, points[0], Date.parse(now))).toBe(
    "Meets target",
  );
  expect(
    evaluatePoint(
      watch.data,
      { ...points[0], shipping: "unknown", shippingCents: null },
      Date.parse(now),
    ),
  ).toBe("Shipping verification required");
  expect(
    seriesStats(points, Date.parse(now), 30, priceSeriesKey(points[0])),
  ).toMatchObject({ count: 1, median: 12999, lowest: 12999 });
  await change({
    op: "alert-preferences",
    alerts: ["target", "available", "free-delivery"],
  });
  await change({ op: "evaluate-alerts" });
  await change({ op: "evaluate-alerts" });
  const events = (await workspace(db(), owner)).events;
  expect(events).toHaveLength(3);
  await change({
    op: "alert-status",
    id: events[0].id,
    status: "acknowledged",
  });
  await change({ op: "clear-alerts", confirm: true });
  await change({ op: "evaluate-alerts" });
  expect((await workspace(db(), owner)).events).toEqual([]);

  const purchaseId = randomUUID();
  await change({
    op: "record-purchase",
    id: purchaseId,
    data: {
      hardware: body(cpu),
      buildId,
      retailerId: "newegg",
      seller: "Newegg",
      purchasedOn: "2026-12-28",
      status: "ordered",
      unitPriceCents: 12999,
      shippingCents: 0,
      taxCents: 1050,
      discountCents: 200,
      quantity: 1,
      condition: "new",
    },
  });
  await change({ op: "purchase-status", id: purchaseId, status: "delivered" });
  expect(await change({ op: "intake", id: purchaseId })).toEqual(
    await change({ op: "intake", id: purchaseId }),
  );

  const anotherSession = await workspace(localAdmin(pg), owner);
  const saved = anotherSession.builds.find(({ id }) => id === buildId)!;
  expect(saved.revision).toBe(2);
  expect(await buildHistory(db(), owner, buildId)).toHaveLength(2);
  expect(buildBudget(saved, anotherSession)).toMatchObject({
    originalCeiling: 80000,
    spentCents: 13849,
    remainingCents: 66151,
    projectedCents: null,
    exclusive: true,
  });
  expect(
    anotherSession.inventory.filter(
      ({ purchaseId: source }) => source === purchaseId,
    ),
  ).toHaveLength(1);
  expect(await workspace(db(), "111")).toMatchObject({
    builds: [],
    inventory: [],
    purchases: [],
    observations: [],
  });
  const archive = await exportArchive(db(), owner);
  expect(await change({ op: "preview-import", archive })).toMatchObject({
    applied: false,
    counts: { builds: 0 },
  });
  expect(await change({ op: "import", archive, confirm: true })).toMatchObject({
    applied: true,
    counts: { purchases: 0 },
  });
  const ledger = anotherSession.purchases[0];
  expect(purchaseBalance(ledger, anotherSession.adjustments).actualCents).toBe(
    13849,
  );
  const adjustId = randomUUID();
  const adjustment = {
    purchaseId,
    quantity: 1,
    refundCents: 13000,
    reason: "return",
  };
  await change({ op: "adjust-purchase", id: adjustId, data: adjustment });
  await change({ op: "adjust-purchase", id: adjustId, data: adjustment });
  const returned = await workspace(db(), owner);
  expect(returned.purchases[0].paymentStatus).toBe("returned");
  expect(returned.adjustments).toHaveLength(1);
  expect(
    returned.inventory.find(({ purchaseId: source }) => source === purchaseId)
      ?.data.quantity,
  ).toBe(0);
  expect(buildBudget(saved, returned).spentCents).toBe(849);
  expect(
    await db().query(
      sql`SELECT count(*)::integer AS count FROM retailer_search_cache`,
    ),
  ).toEqual([{ count: 0 }]);
});

it("rolls back duplicate and excessive quantities, and validates a clean archive before importing", async () => {
  const archive = await exportArchive(db(), owner);
  const pg2 = await PGlite.create();
  try {
    await migrate(drizzle(pg2), { migrationsFolder: "drizzle" });
    await pg2.query("INSERT INTO authorized_owner(github_id) VALUES ($1)", [
      owner,
    ]);
    const fresh = localAdmin(pg2);
    const preview = mutation.parse({ op: "preview-import", archive });
    expect(await trackingMutation(fresh, owner, preview, now)).toMatchObject({
      applied: false,
      counts: { builds: 2, adjustments: 1 },
    });
    expect((await workspace(fresh, owner)).builds).toEqual([]);
    expect(
      await trackingMutation(
        fresh,
        owner,
        mutation.parse({ op: "import", archive, confirm: true }),
        now,
      ),
    ).toMatchObject({ applied: true });
    expect((await workspace(fresh, owner)).purchases[0].paymentStatus).toBe(
      "returned",
    );

    const part = optimizerParts.find(({ kind }) => kind === "cpu")!;
    const id = randomUUID();
    const record = mutation.parse({
      op: "record-purchase",
      id,
      data: {
        hardware: body(part),
        status: "planned",
        quantity: 1,
        purchaseAt: now,
        purchasedOn: "2026-12-28",
        retailerId: "newegg",
        unitPriceCents: 14000,
        taxCents: 0,
        shippingCents: 0,
        discountCents: 0,
        condition: "new",
      },
    });
    await trackingMutation(fresh, owner, record, now);
    const invalid = mutation.parse({
      op: "adjust-purchase",
      id: randomUUID(),
      data: {
        purchaseId: id,
        quantity: 2,
        refundCents: 0,
        reason: "cancellation",
      },
    });
    await expect(trackingMutation(fresh, owner, invalid, now)).rejects.toThrow(
      "exceeds",
    );
    const valid = mutation.parse({
      op: "adjust-purchase",
      id: randomUUID(),
      data: {
        purchaseId: id,
        quantity: 1,
        refundCents: 0,
        reason: "cancellation",
      },
    });
    await trackingMutation(fresh, owner, valid, now);
    expect(
      (await workspace(fresh, owner)).purchases.find((row) => row.id === id)
        ?.paymentStatus,
    ).toBe("cancelled");
  } finally {
    await pg2.close();
  }
}, 20_000);

it("serializes simultaneous requests for the last available unit", async () => {
  const [{ id: first }, { id: second }] = (await workspace(db(), owner)).builds;
  const part = optimizerParts.find(({ kind }) => kind === "memory")!;
  const inventoryId = randomUUID();
  await change({
    op: "save-inventory",
    id: inventoryId,
    data: {
      hardware: body(part),
      quantity: 1,
      condition: "used",
      status: "available",
    },
  });
  const results = await Promise.allSettled(
    [first, second].map((buildId) =>
      change({ op: "allocate", data: { buildId, inventoryId, quantity: 1 } }),
    ),
  );
  expect(results.map(({ status }) => status).sort()).toEqual([
    "fulfilled",
    "rejected",
  ]);
  const rows = (await workspace(db(), owner)).allocations.filter(
    (row) => row.inventoryId === inventoryId,
  );
  expect(rows).toHaveLength(1);
  expect(rows[0].quantity).toBe(1);
});

it("requires explicit confirmation and preserves the purchase ledger on build deletion", async () => {
  const current = await workspace(db(), owner);
  const build = current.builds.find(
    ({ data }) => data.name === "Ubuntu workstation",
  )!;
  expect(
    mutation.safeParse({
      op: "delete-build",
      id: build.id,
      expected: build.revision,
    }).success,
  ).toBe(false);
  await change({
    op: "delete-build",
    id: build.id,
    expected: build.revision,
    confirm: true,
  });
  const updated = await workspace(db(), owner);
  expect(updated.builds.some(({ id }) => id === build.id)).toBe(false);
  expect(
    updated.watches.every(({ data }) => !data.buildIds.includes(build.id)),
  ).toBe(true);
  expect(updated.allocations.every(({ buildId }) => buildId !== build.id)).toBe(
    true,
  );
  expect(await buildHistory(db(), owner, build.id)).toHaveLength(0);
  expect(
    updated.purchases.some(
      ({ data, paymentStatus }) =>
        data.buildId === undefined && paymentStatus === "returned",
    ),
  ).toBe(true);
});
