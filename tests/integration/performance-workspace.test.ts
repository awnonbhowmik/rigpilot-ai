import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { localAdmin } from "../../scripts/database/catalog";
import {
  readPerformance,
  savePerformance,
} from "@/features/performance/model/private-store";
import { optimizerParts } from "@/features/catalog/model/optimizer-pool";
import { benchmarkBasis } from "@/features/performance/model/comparison";

let pg: PGlite;
const owner = "25803";
const at = "2026-12-28T22:00:00Z";
const cpu = {
  key: "intel-mobile-i7-10750h",
  kind: "cpu",
  manufacturer: "Intel",
  model: "Core i7-10750H",
  platform: "mobile",
  scope: "owner-described",
};
const gpu = {
  key: "nvidia-mobile-2060",
  kind: "gpu",
  manufacturer: "NVIDIA",
  model: "GeForce RTX 2060 Mobile",
  platform: "mobile",
  scope: "owner-described",
};
const systemId = randomUUID();
beforeAll(async () => {
  pg = await PGlite.create();
  await migrate(drizzle(pg), { migrationsFolder: "drizzle" });
  await pg.query("INSERT INTO authorized_owner(github_id) VALUES ($1)", [
    owner,
  ]);
}, 20000);
afterAll(async () => pg?.close());

it("keeps the user-described mobile system private and validates recorded benchmark imports", async () => {
  const store = localAdmin(pg);
  const system = {
    name: "Synthetic Acer Predator baseline",
    device: "laptop",
    manufacturer: "Acer",
    model: "Predator Helios 300 PH315-53",
    cpu,
    gpu,
    ramGiB: 64,
    storageGB: 1000,
    os: "linux",
    osVersion: "Ubuntu 24.04",
  };
  await savePerformance(
    store,
    owner,
    { op: "save-system", id: systemId, data: system },
    at,
  );
  expect(await readPerformance(store, "30001")).toMatchObject({
    systems: [],
    measurements: [],
  });
  const loaded = await readPerformance(store, owner);
  expect(loaded.systems[0].data).toMatchObject({
    gpu,
    cpu,
    device: "laptop",
    ramGiB: 64,
  });
  expect(loaded.systems[0].data.gpu?.powerLimitWatts).toBeUndefined();
  expect(loaded.measurements).toEqual([]);
  const row = {
    systemId,
    device: "gpu",
    suite: "Synthetic Linux CUDA test",
    version: "1.0",
    workload: "machine-learning",
    unit: "samples/sec",
    classification: "owner-measured",
    measuredAt: at,
    samples: [10, 11, 12],
    protocol: {
      basis: "controlled",
      test: "fixed input",
      backend: "CUDA",
      configuration: "test fixture",
      os: "linux",
      osVersion: "Ubuntu 24.04",
      architecture: "x86-64",
      driver: "fixture 1",
      direction: "max",
    },
  };
  await savePerformance(
    store,
    owner,
    { op: "save-benchmarks", rows: [row] },
    at,
  );
  const measurement = (await readPerformance(store, owner)).measurements[0]
    .data;
  expect(measurement).toMatchObject({
    source: { mode: "user" },
    score: 11,
    evidence: { distribution: { count: 3 } },
  });
  expect(benchmarkBasis(measurement)).toBeUndefined();
  await expect(
    savePerformance(store, owner, { op: "save-benchmarks", rows: [row] }, at),
  ).rejects.toThrow("already recorded");
  const desktop = optimizerParts.find(({ kind }) => kind === "gpu")!;
  await expect(
    savePerformance(
      store,
      owner,
      {
        op: "save-system",
        id: systemId,
        expected: 1,
        data: {
          ...system,
          gpu: { ...gpu, platform: "desktop", catalogId: desktop.id },
        },
      },
      at,
    ),
  ).rejects.toThrow();
  expect(
    await store.query(
      sql`SELECT count(*)::integer AS count FROM benchmark_aggregate`,
    ),
  ).toEqual([{ count: 0 }]);
});

it("stores owner-only range and cost scenarios without persisting catalogs or provider offers", async () => {
  const store = localAdmin(pg);
  const mode = {
    mode: "idle",
    activeHours: 10,
    power: { kind: "estimated-ac", watts: { low: 20, high: 30 } },
  };
  const energy = {
    scope: "system",
    activeDays: 250,
    rateCentsPerKwh: 17,
    modes: [mode],
  };
  const cost = { years: 3, acquisitionCents: 0, shippingCents: 0, taxCents: 0 };
  const id = randomUUID();
  await savePerformance(
    store,
    owner,
    {
      op: "save-energy",
      id,
      data: { name: "Recorded assumptions", profile: energy },
    },
    at,
  );
  await savePerformance(
    store,
    owner,
    {
      op: "save-scenario",
      id,
      data: {
        name: "Compare",
        baselineName: "Keep",
        candidateName: "Upgrade",
        systemId,
        baselinePower: energy,
        candidatePower: energy,
        baseline: cost,
        candidate: { ...cost, upgradeCents: 45000 },
      },
    },
    at,
  );
  expect(await readPerformance(store, owner)).toMatchObject({
    energy: [{ revision: 1 }],
    scenarios: [{ data: { candidate: { upgradeCents: 45000 } } }],
  });
  await expect(
    savePerformance(
      store,
      owner,
      { op: "delete-system", id: systemId, expected: 9, confirm: true },
      at,
    ),
  ).rejects.toThrow("changed");
  await savePerformance(
    store,
    owner,
    { op: "delete-system", id: systemId, expected: 1, confirm: true },
    at,
  );
  expect((await readPerformance(store, owner)).measurements).toHaveLength(0);
});
