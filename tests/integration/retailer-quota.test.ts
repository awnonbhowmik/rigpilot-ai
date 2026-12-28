import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { defaultRetailerPreferences } from "@/config/retailers";
import { createQuota } from "@/lib/retailers/quota";
import { RetailerError } from "@/lib/retailers/errors";
import { searchRetailers } from "@/lib/retailers/search";
import { localAdmin } from "../../scripts/catalog/database";
import manifest from "../../data/buildcores/manifest.json";
import snapshot from "../../public/catalog-data/sample.json";

const part = snapshot[0];
const ids = ["a", "b", "c", "d"].map((letter) => letter.repeat(64));
let pg: PGlite;
beforeAll(async () => {
  pg = await PGlite.create();
  await migrate(drizzle(pg), { migrationsFolder: "drizzle" });
  await pg.query(
    'INSERT INTO catalog_components (id,kind,specification,"retrievedAt") VALUES ($1,$2,$3::jsonb,now())',
    [part.id, part.kind, JSON.stringify(part)],
  );
  await pg.query(
    "INSERT INTO catalog_datasets(provider,revision,repository,license,retrieved_at) VALUES($1,$2,$3,$4,now())",
    [
      manifest.provider,
      manifest.revision,
      manifest.repository,
      manifest.license,
    ],
  );
  await pg.query(
    "UPDATE catalog_components SET provider=$1,revision=$2,source_ref=$3,name_key='part', manufacturer_key='maker',search_text='part',imported_at=now() WHERE id=$4",
    [manifest.provider, manifest.revision, part.source.reference, part.id],
  );
}, 20_000);
afterAll(async () => pg?.close());

it("deduplicates leases and atomically enforces persistent limits through restarts and UTC boundaries", async () => {
  const database = localAdmin(pg);
  let time = new Date("2026-12-31T22:59:00Z");
  const quotas = () =>
    createQuota(database, { hourly: 1, monthly: 2 }, true, () => time);
  await expect(quotas().open(ids[0], part.id, false)).rejects.toMatchObject({
    code: "disabled",
  });
  await quotas().configure({
    enabled: true,
    cacheSeconds: 300,
    preferences: defaultRetailerPreferences,
  });
  const first = await quotas().open(ids[0], part.id, false);
  if (!("lease" in first)) throw new Error("Expected lease");
  await expect(quotas().open(ids[0], part.id, false)).rejects.toMatchObject({
    code: "busy",
  });
  const next = await quotas().open(ids[1], part.id, false);
  if (!("lease" in next)) throw new Error("Expected lease");
  await expect(quotas().open(ids[2], part.id, false)).rejects.toMatchObject({
    code: "busy",
  });

  const both = await Promise.allSettled([
    quotas().reserve(first, "shopping"),
    quotas().reserve(next, "shopping"),
  ]);
  expect(both.map(({ status }) => status).sort()).toEqual([
    "fulfilled",
    "rejected",
  ]);
  expect(await quotas().settings()).toMatchObject({
    hourly: { used: 1, remaining: 0 },
    monthly: { used: 1, remaining: 1 },
  });
  await quotas().finish(first, [{ fact: "cached" }]);
  await quotas().finish(next);
  expect(await quotas().open(ids[0], part.id, false)).toEqual({
    cached: [{ fact: "cached" }],
  });
  await expect(quotas().open(ids[0], part.id, true)).rejects.toMatchObject({
    code: "quota",
  });

  time = new Date("2026-12-31T23:01:00Z");
  const last = await quotas().open(ids[2], part.id, true);
  if (!("lease" in last)) throw new Error("Expected lease");
  await quotas().reserve(last, "shopping");
  await quotas().finish(last);
  time = new Date("2027-01-01T00:01:00Z");
  expect(await quotas().settings()).toMatchObject({
    hourly: { used: 0, remaining: 1 },
    monthly: { used: 0, remaining: 2 },
  });
  const newMonth = await quotas().open(ids[2], part.id, false);
  if (!("lease" in newMonth)) throw new Error("Expected lease");
  await quotas().configure({
    enabled: false,
    cacheSeconds: 300,
    preferences: defaultRetailerPreferences,
  });
  await expect(quotas().reserve(newMonth, "shopping")).rejects.toMatchObject({
    code: "disabled",
  });
  expect(
    await database.query(sql`SELECT stage FROM retailer_reservation`),
  ).toEqual([{ stage: "shopping" }, { stage: "shopping" }]);
});

it("fails closed if the database reservation fails, before contacting the shopping provider", async () => {
  const database = localAdmin(pg);
  const unavailable = {
    ...database,
    async transaction() {
      throw new Error("Database unavailable");
    },
  };
  const quota = createQuota(unavailable, { hourly: 20, monthly: 200 }, false);
  const allowance = vi.fn(async () => 250);
  const search = vi.fn(async () => []);
  await expect(
    searchRetailers({
      owner: "123456",
      secret: "test-secret",
      db: unavailable,
      quota,
      provider: { id: "mock", allowance, search },
      query: {
        componentId: part.id,
        preferences: defaultRetailerPreferences,
        refresh: false,
        includeShippingReview: false,
      },
    }),
  ).rejects.toThrow("Database unavailable");
  expect(allowance).not.toHaveBeenCalled();
  expect(search).not.toHaveBeenCalled();
  expect(new RetailerError("unavailable").message).not.toContain("Database");
});

it("keeps the public reader out of private tables and the private role out of catalog writes", async () => {
  await pg.exec(`CREATE ROLE fixture_public_catalog;
    CREATE ROLE fixture_private_runtime;
    GRANT USAGE ON SCHEMA public TO fixture_public_catalog, fixture_private_runtime;
    GRANT SELECT ON catalog_components TO fixture_public_catalog, fixture_private_runtime;
    GRANT SELECT ON authorized_owner TO fixture_private_runtime;
    GRANT SELECT, UPDATE ON retailer_control TO fixture_private_runtime;`);
  try {
    await pg.exec("SET ROLE fixture_public_catalog");
    expect(
      (await pg.query("SELECT id FROM catalog_components")).rows,
    ).toHaveLength(1);
    await expect(pg.query("SELECT * FROM auth_session")).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      pg.query("SELECT * FROM retailer_usage_window"),
    ).rejects.toThrow(/permission denied/);
    await pg.exec("SET ROLE fixture_private_runtime");
    expect(
      (await pg.query("SELECT provider FROM retailer_control")).rows,
    ).toEqual([{ provider: "serpapi" }]);
    await expect(
      pg.query("UPDATE authorized_owner SET enabled=false"),
    ).rejects.toThrow(/permission denied/);
    await expect(pg.query("DELETE FROM catalog_components")).rejects.toThrow(
      /permission denied/,
    );
  } finally {
    await pg.exec("RESET ROLE");
  }
});

it("persists manual prices for the owner without an enabled retailer provider and supports replacement and deletion", async () => {
  const { listSelections, manualOffer, removeSelection, saveSelection } =
    await import("../../src/lib/retailers/selections");
  await pg.query("INSERT INTO authorized_owner(github_id) VALUES ('11111')");
  const db = localAdmin(pg);
  const userPart = "user-owned-example";
  const makeOffer = (priceCents: number) =>
    manualOffer({
      componentId: userPart,
      retailer: "Local receipt",
      priceCents,
      shippingCents: null,
      marketplace: null,
      homeDelivery: false,
      condition: "used",
      availability: "unknown",
      checkedAt: "2026-01-01",
    });
  await saveSelection(db, "11111", makeOffer(5000));
  await saveSelection(db, "11111", makeOffer(4500));
  expect(await listSelections(db, "22222")).toEqual([]);
  expect(await listSelections(db, "11111", false)).toEqual([
    expect.objectContaining({
      componentId: userPart,
      priceCents: 4500,
      shippingCents: null,
    }),
  ]);
  await removeSelection(db, "11111", userPart);
  expect(await listSelections(db, "11111")).toEqual([]);
});

it("reuses a permitted result across identical searches and issues a trusted offer ticket", async () => {
  const database = localAdmin(pg);
  const quota = createQuota(database, { hourly: 20, monthly: 200 }, true);
  const preferences = {
    ...defaultRetailerPreferences,
    conditions: ["new"] as "new"[],
    allowMarketplace: false,
  };
  await quota.configure({ enabled: true, cacheSeconds: 180, preferences });
  const { readOfferTicket } = await import("../../src/lib/retailers/ticket");
  const { retailerResultSchema } = await import("../../src/schemas/retailer");
  const offer = retailerResultSchema.parse({
    id: "synthetic-offer",
    title: "Verified fixture",
    componentId: part.id,
    retailerId: "best-buy",
    seller: "Best Buy",
    marketplace: false,
    condition: "new",
    currency: "USD",
    priceCents: 25000,
    shippingStatus: "unknown",
    shippingCents: null,
    homeDelivery: null,
    availability: "in-stock",
    match: { status: "probable", evidence: ["Fixture part number"] },
    source: {
      provider: "serpapi-google-shopping",
      mode: "external",
      reference: "synthetic",
      retrievedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    },
  });
  const allowance = vi.fn(async () => 20);
  const search = vi.fn(
    async (_input, reserve: (stage: "shopping") => Promise<void>) => {
      await reserve("shopping");
      return [offer];
    },
  );
  const args = {
    owner: "55555",
    secret: "synthetic-test-only",
    db: database,
    quota,
    provider: { id: "mock", allowance, search },
    query: {
      componentId: part.id,
      preferences,
      refresh: false,
      includeShippingReview: true,
    },
  };
  const fresh = await searchRetailers(args);
  expect(fresh).toMatchObject({
    reused: false,
    providerRemaining: 19,
    offers: [{ offer }],
  });
  const ticket = fresh.offers[0].ticket;
  expect(ticket).toBeTruthy();
  expect(readOfferTicket(ticket!, args.owner, args.secret)).toEqual(offer);
  expect((await searchRetailers(args)).reused).toBe(true);
  expect(allowance).toHaveBeenCalledTimes(1);
  expect(search).toHaveBeenCalledTimes(1);
});
