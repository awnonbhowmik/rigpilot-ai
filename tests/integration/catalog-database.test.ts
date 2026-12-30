import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, expect, it } from "vitest";
import { catalogSearchSchema } from "@/schemas/catalog";
import { createPostgresCatalog } from "@/features/catalog/model/sql-reader";
import { importedCandidates } from "@/features/catalog/model/candidates.server";
import { localAdmin } from "../../scripts/database/catalog";
import { importCatalog } from "../../scripts/catalog/store";

const recordPath = "open-db/CPU/6b03b443-7b22-491c-b301-7e2a285359df.json";
const malformedPath = "open-db/GPU/ad2dd5e9-8853-49cb-857e-f1d80e3a5d13.json";
const raw = {
  opendb_id: "6b03b443-7b22-491c-b301-7e2a285359df",
  metadata: { name: "Example CPU", manufacturer: "Example" },
  identifiers: { identifiers: [{ type: "mpn", value: "EX-100" }] },
  socket: "LGA 1700",
};
let pg: PGlite;

beforeAll(async () => {
  pg = await PGlite.create();
  await migrate(drizzle(pg), { migrationsFolder: "drizzle" });
  await migrate(drizzle(pg), { migrationsFolder: "drizzle" });
}, 20_000);
afterAll(async () => pg?.close());

it("applies migrations, safely replays imports and queries filtered PostgreSQL rows", async () => {
  const db = localAdmin(pg);
  const paths = [recordPath, recordPath, malformedPath];
  const supply = (name: string) => async (path: string) =>
    path === malformedPath
      ? "[]"
      : JSON.stringify({ ...raw, metadata: { ...raw.metadata, name } });
  const first = await importCatalog(db, supply("Example CPU"), paths);
  expect(first).toMatchObject({
    imported: 1,
    duplicate: 1,
    rejected: 1,
    incomplete: 1,
  });
  const second = await importCatalog(db, supply("Example CPU"), paths);
  expect(second).toMatchObject({ imported: 0, updated: 0, unchanged: 1 });
  const updated = await importCatalog(db, supply("Updated CPU"), [recordPath]);
  expect(updated).toMatchObject({ updated: 1, imported: 0 });

  const provider = createPostgresCatalog(db);
  const filtered = await provider.browse(
    catalogSearchSchema.parse({
      kind: "cpu",
      spec: "LGA 1700",
      manufacturer: "EXAMPLE",
      name: "EX-100",
    }),
  );
  expect(filtered.items.map(({ name }) => name)).toEqual(["Updated CPU"]);
  expect(filtered.manufacturers).toEqual(["Example"]);
  expect(
    (await provider.browse(catalogSearchSchema.parse({ name: "' OR 1=1 --" })))
      .items,
  ).toEqual([]);
  expect(
    (
      await provider.browse(
        catalogSearchSchema.parse({ kind: "gpu", spec: "12" }),
      )
    ).items,
  ).toEqual([]);
  expect(await provider.get(filtered.items[0].id)).toMatchObject({
    name: "Updated CPU",
  });
  expect(
    await db.query(
      sql`SELECT status FROM catalog_import_runs ORDER BY started_at`,
    ),
  ).toEqual([
    { status: "complete" },
    { status: "complete" },
    { status: "complete" },
  ]);
  expect(
    await db.query(
      sql`SELECT kind FROM catalog_import_issues WHERE run_id=${first.runId}::uuid ORDER BY position`,
    ),
  ).toEqual([
    { kind: "incomplete" },
    { kind: "duplicate" },
    { kind: "rejected" },
  ]);
  const coolerPath =
    "open-db/CPUCooler/47be70e3-d8c1-4ffe-b74a-9b0dcc71a7ee.json";
  await importCatalog(
    db,
    async (path) =>
      JSON.stringify(
        path === coolerPath
          ? {
              opendb_id: "47be70e3-d8c1-4ffe-b74a-9b0dcc71a7ee",
              metadata: { name: "Example Cooler" },
              cpu_sockets: ["LGA 1700", "AM4"],
            }
          : {
              opendb_id: "ad2dd5e9-8853-49cb-857e-f1d80e3a5d13",
              metadata: {
                name: "Example GPU",
                manufacturer: "Reference board",
              },
              memory: 12,
            },
      ),
    [malformedPath, coolerPath],
  );
  const browse = (query: Record<string, unknown>) =>
    provider.browse(catalogSearchSchema.parse(query));
  expect(
    (await browse({ kind: "gpu", spec: "12" })).items.map(({ name }) => name),
  ).toEqual(["Example GPU"]);
  expect((await browse({ kind: "gpu", spec: "13" })).items).toEqual([]);
  expect(
    (await browse({ kind: "cooling", spec: "LGA 1700" })).items.map(
      ({ name }) => name,
    ),
  ).toEqual(["Example Cooler"]);
  expect((await browse({ pageSize: "2" })).hasNext).toBe(true);
  expect((await browse({ pageSize: "2", page: "2" })).items).toHaveLength(1);
  expect(
    (
      await browse({
        kind: "gpu",
        sort: "relevance",
        name: "example-gpu",
        filters: {
          memoryGiB: { min: 12, max: 16 },
          manufacturer: { values: ["Reference board", "Another board"] },
        },
      })
    ).items.map(({ name }) => name),
  ).toEqual(["Example GPU"]);
  expect(
    (
      await browse({
        kind: "cooling",
        filters: { supportedSockets: { values: ["AM4", "AM5"] } },
      })
    ).items,
  ).toHaveLength(1);
  const eligible = await importedCandidates(db, {
    socket: "LGA 1700",
    vram: 12,
    cuda: true,
    workload: "development",
  });
  expect(eligible.map(({ name }) => name)).toEqual(
    expect.arrayContaining(["Updated CPU", "Example GPU", "Example Cooler"]),
  );
  expect(
    (await importedCandidates(db, { vram: 16 })).some(
      ({ kind }) => kind === "gpu",
    ),
  ).toBe(false);
});

it("paginates grouped results in PostgreSQL and returns only matching exact variants", async () => {
  const db = localAdmin(pg);
  const ids = [
    ["6b03b443-7b22-491c-b301-7e2a285359df", "AMD Ryzen 5 7600", "AM5"],
    ["04984638-674b-4384-8866-a7b20d55f8b4", "AMD Ryzen 5 5600", "AM4"],
    ["4dcfffec-423b-4052-8aca-db6c0f84bb43", "AMD Ryzen 7 7800X3D", "AM5"],
  ];
  await importCatalog(
    db,
    async (path) => {
      const [id, name, socket] = ids.find(([id]) =>
        path.endsWith(`${id}.json`),
      )!;
      return JSON.stringify({
        ...raw,
        opendb_id: id,
        metadata: { name, manufacturer: "AMD" },
        socket,
      });
    },
    ids.map(([id]) => `open-db/CPU/${id}.json`),
  );
  const provider = createPostgresCatalog(db);
  const query = { kind: "cpu", grouped: true, pageSize: 1 };
  const first = await provider.browse(catalogSearchSchema.parse(query));
  expect(first.items.map(({ name }) => name)).toEqual(["AMD Ryzen 5 5600"]);
  expect(first.variants?.[first.items[0].id]?.map(({ name }) => name)).toEqual([
    "AMD Ryzen 5 7600",
  ]);
  expect(first.hasNext).toBe(true);
  const second = await provider.browse(
    catalogSearchSchema.parse({ ...query, page: 2 }),
  );
  expect(second.items.map(({ name }) => name)).toEqual(["AMD Ryzen 7 7800X3D"]);
  expect(second.hasNext).toBe(false);
  const filtered = await provider.browse(
    catalogSearchSchema.parse({ ...query, name: "7600", sort: "relevance" }),
  );
  expect(filtered.items.map(({ name }) => name)).toEqual(["AMD Ryzen 5 7600"]);
  expect(filtered.variants).toEqual({});
});
