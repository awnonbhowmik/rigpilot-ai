import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createAiQuota, periods } from "@/lib/ai/quota";
import { localAdmin } from "../../scripts/catalog/database";

let pg: PGlite;
beforeAll(async () => {
  pg = await PGlite.create();
  await migrate(drizzle(pg), { migrationsFolder: "drizzle" });
}, 20_000);
beforeEach(async () => {
  await pg.exec(
    "DELETE FROM ai_request; UPDATE ai_control SET enabled=false, cooldown_until=NULL;",
  );
});
afterAll(async () => pg?.close());

const open = (input = {}) =>
  createAiQuota(localAdmin(pg), "gemini", {
    minute: 2,
    day: 10,
    month: 100,
    tokens: 16000,
    ...input,
  });
const digest = (letter: string) => letter.repeat(64);

it("persists reservations with independent concurrency, deduplication and request caps", async () => {
  await expect(open().reserve(digest("a"), 500)).rejects.toMatchObject({
    code: "disabled",
  });
  await open().configure(true);
  const concurrent = await Promise.allSettled([
    open().reserve(digest("a"), 500),
    open().reserve(digest("b"), 500),
  ]);
  const winner = concurrent.find(({ status }) => status === "fulfilled");
  const loser = concurrent.find(({ status }) => status === "rejected");
  expect(winner).toBeDefined();
  expect(loser?.status === "rejected" ? loser.reason : undefined).toMatchObject(
    { code: "busy" },
  );
  if (winner?.status !== "fulfilled") throw new Error("Expected a reservation");
  await open().finish(winner.value);
  const active = await pg.query<{ digest: string }>(
    "SELECT digest FROM ai_request",
  );
  await expect(
    open().reserve(active.rows[0].digest, 500),
  ).rejects.toMatchObject({ code: "duplicate" });
  await open().finish(await open().reserve(digest("c"), 500));
  await expect(open().reserve(digest("d"), 500)).rejects.toMatchObject({
    code: "quota",
  });
  expect(await open().settings()).toMatchObject({
    enabled: true,
    usage: {
      minute: { used: 2, limit: 2 },
      day: { used: 2 },
      month: { used: 2 },
      tokens: { used: 1000 },
    },
  });
  expect(
    (await pg.query("SELECT * FROM retailer_usage_window")).rows,
  ).toHaveLength(0);
});

it("enforces provider-limited caps, token reservations, cooldown and the owner switch", async () => {
  const quota = open({ minute: 1, day: 1, month: 1, tokens: 300 });
  await quota.configure(true);
  await expect(quota.reserve(digest("a"), 301)).rejects.toMatchObject({
    code: "quota",
  });
  const first = await quota.reserve(digest("a"), 300);
  await quota.finish(first, 90);
  await expect(quota.reserve(digest("b"), 100)).rejects.toMatchObject({
    code: "cooldown",
  });
  await quota.configure(false);
  await expect(quota.reserve(digest("b"), 100)).rejects.toMatchObject({
    code: "disabled",
  });
  expect(await quota.settings()).toMatchObject({
    enabled: false,
    usage: { minute: { used: 1, limit: 1 } },
  });
});

it("accounts for Pacific day rollover and DST with an independent UTC month", () => {
  const winter = periods(new Date("2026-12-01T07:59:01Z"));
  expect(winter.day.toISOString()).toBe("2026-11-30T08:00:00.000Z");
  expect(winter.dayReset.toISOString()).toBe("2026-12-01T08:00:00.000Z");
  expect(winter.month.toISOString()).toBe("2026-12-01T00:00:00.000Z");
  const spring = periods(new Date("2026-03-08T10:30:00Z"));
  expect(spring.day.toISOString()).toBe("2026-03-08T08:00:00.000Z");
  expect(spring.dayReset.toISOString()).toBe("2026-03-09T07:00:00.000Z");
});
