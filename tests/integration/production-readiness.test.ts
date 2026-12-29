import { randomUUID } from "node:crypto";
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  copyFile,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { localAdmin } from "../../scripts/database/catalog";
import { readDatabaseReadiness } from "@/lib/database/readiness";
import {
  applyRolePolicy,
  roleCapabilities,
  roleNames,
} from "@/lib/database/role-policy";
import { exportArchive, trackingMutation } from "@/lib/database/tracking/store";
import { mutation, privateArchive } from "@/features/owner/model/model";
import {
  readPerformance,
  savePerformance,
} from "@/features/performance/model/private-store";

const owner = "85203";
const otherOwner = "85204";
const time = "2026-12-01T16:00:00Z";

it("upgrades a populated earlier schema, audits actual restricted roles, and preserves data after a failed migration", async () => {
  const pg = await PGlite.create();
  const trial = await mkdtemp(join(tmpdir(), "rigpilot-migration-test-"));
  const meta = join(trial, "meta");
  try {
    await mkdir(meta);
    const journal = JSON.parse(
      await readFile("drizzle/meta/_journal.json", "utf8"),
    ) as {
      entries: {
        tag: string;
        idx: number;
        when: number;
        breakpoints: boolean;
      }[];
    };
    for (const { tag } of journal.entries)
      await copyFile(join("drizzle", tag + ".sql"), join(trial, tag + ".sql"));
    const initial = journal.entries.slice(0, -1);
    await writeFile(
      join(meta, "_journal.json"),
      JSON.stringify({ ...journal, entries: initial }),
    );
    await migrate(drizzle(pg), { migrationsFolder: trial });
    await pg.query("INSERT INTO authorized_owner (github_id) VALUES ($1)", [
      owner,
    ]);
    const db = localAdmin(pg);
    const buildId = randomUUID();
    await trackingMutation(
      db,
      owner,
      mutation.parse({
        op: "save-build",
        id: buildId,
        data: {
          name: "Synthetic migrated build",
          draft: [],
          settings: { options: {}, userEvidence: [] },
          evidenceVersion: "fixture",
        },
      }),
      time,
    );
    expect((await readDatabaseReadiness(db)).schema).toBe(false);
    await writeFile(join(meta, "_journal.json"), JSON.stringify(journal));
    await migrate(drizzle(pg), { migrationsFolder: trial });
    expect((await exportArchive(db, owner)).builds[0].id).toBe(buildId);
    expect(await readDatabaseReadiness(db, owner)).toMatchObject({
      schema: true,
      ownerConfigured: true,
      tracking: { savedBuilds: 1 },
      quota: { available: true },
    });

    await pg.exec(
      "CREATE ROLE rigpilot_catalog_reader LOGIN; CREATE ROLE rigpilot_private_runtime LOGIN",
    );
    await applyRolePolicy(db, "catalog");
    await applyRolePolicy(db, "runtime");
    expect(
      await roleCapabilities(db, "runtime", roleNames.runtime),
    ).toMatchObject({
      missing: [],
      can_create: false,
      schema_usage: true,
      column_update: true,
      sequence_usage: true,
    });

    await pg.exec("SET ROLE rigpilot_catalog_reader");
    await expect(
      pg.query("SELECT count(*) FROM public.catalog_components"),
    ).resolves.toBeDefined();
    await expect(
      pg.query("SELECT id FROM public.saved_builds"),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      pg.query(
        "UPDATE public.catalog_components SET name_key = 'fixture' WHERE false",
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await pg.exec("RESET ROLE; SET ROLE rigpilot_private_runtime");
    expect((await exportArchive(db, owner)).builds).toHaveLength(1);
    expect((await exportArchive(db, otherOwner)).builds).toEqual([]);
    await expect(
      pg.query(
        "UPDATE public.authorized_owner SET enabled = false WHERE false",
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      pg.query("DELETE FROM public.benchmark_aggregate WHERE false"),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      pg.query("CREATE TABLE public.fixture_permission_test (id int)"),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      pg.query("SELECT * FROM drizzle.__drizzle_migrations"),
    ).rejects.toMatchObject({ code: "42501" });
    await pg.exec("RESET ROLE");

    const last = journal.entries.at(-1)!;
    const tag = "rollback_fixture";
    await writeFile(
      join(trial, tag + ".sql"),
      "CREATE TABLE public.rollback_fixture (id int);--> statement-breakpoint\nSELECT 1 / 0;",
    );
    await writeFile(
      join(meta, "_journal.json"),
      JSON.stringify({
        ...journal,
        entries: [
          ...journal.entries,
          { ...last, tag, idx: last.idx + 1, when: last.when + 1 },
        ],
      }),
    );
    await expect(
      migrate(drizzle(pg), { migrationsFolder: trial }),
    ).rejects.toThrow();
    expect(
      await db.query(
        sql`SELECT to_regclass('public.rollback_fixture') AS name`,
      ),
    ).toEqual([{ name: null }]);
    expect((await exportArchive(db, owner)).builds[0].id).toBe(buildId);
  } finally {
    await pg.close();
    await rm(trial, { recursive: true, force: true });
  }
}, 30_000);

it("previews and restores a version 2 archive atomically without owner identity or duplicate records", async () => {
  const first = await PGlite.create();
  const second = await PGlite.create();
  try {
    for (const [pg, account] of [
      [first, owner],
      [second, otherOwner],
    ] as const) {
      await migrate(drizzle(pg), { migrationsFolder: "drizzle" });
      await pg.query("INSERT INTO authorized_owner (github_id) VALUES ($1)", [
        account,
      ]);
    }
    const source = localAdmin(first);
    const target = localAdmin(second);
    const systemId = randomUUID();
    await savePerformance(
      source,
      owner,
      {
        op: "save-system",
        id: systemId,
        data: { name: "Synthetic laptop", device: "laptop", os: "linux" },
      },
      time,
    );
    await savePerformance(
      source,
      owner,
      {
        op: "save-benchmarks",
        rows: [
          {
            systemId,
            device: "system",
            suite: "Synthetic",
            version: "1.0",
            workload: "development",
            unit: "seconds",
            classification: "owner-measured",
            measuredAt: time,
            samples: [10, 12, 11],
            protocol: {
              test: "compile",
              backend: "cpu",
              configuration: "fixture",
              os: "linux",
              osVersion: "Ubuntu 24.04",
              architecture: "x86-64",
              direction: "min",
              basis: "controlled",
            },
          },
        ],
      },
      time,
    );
    const power = {
      scope: "system",
      activeDays: 365,
      modes: [
        {
          mode: "idle",
          activeHours: 24,
          power: { kind: "measured-ac", watts: 25 },
        },
      ],
    };
    await savePerformance(
      source,
      owner,
      {
        op: "save-energy",
        id: randomUUID(),
        data: { name: "Synthetic idle", profile: power },
      },
      time,
    );
    await savePerformance(
      source,
      owner,
      {
        op: "save-scenario",
        id: randomUUID(),
        data: {
          name: "Synthetic ownership",
          baselineName: "Existing",
          candidateName: "Proposed",
          systemId,
          baselinePower: power,
          candidatePower: power,
          baseline: { years: 3 },
          candidate: { years: 3 },
        },
      },
      time,
    );
    const fixture = privateArchive.parse({
      ...(await exportArchive(source, owner)),
      version: 2,
      performance: await readPerformance(source, owner),
    });
    expect(fixture.version).toBe(2);
    expect(JSON.stringify(fixture)).not.toContain(owner);
    const restore = (apply: boolean, archive: unknown = fixture) =>
      trackingMutation(
        target,
        otherOwner,
        mutation.parse(
          apply
            ? { op: "import", confirm: true, archive }
            : { op: "preview-import", archive },
        ),
        time,
      );
    expect(await restore(false)).toMatchObject({
      applied: false,
      counts: { systems: 1, measurements: 1, energy: 1, scenarios: 1 },
    });
    expect(await readPerformance(target, otherOwner)).toMatchObject({
      systems: [],
      measurements: [],
    });
    const invalid = privateArchive.parse(fixture);
    if (invalid.version !== 2) throw new Error("Expected version 2");
    invalid.performance.measurements[0].systemId = randomUUID();
    await expect(restore(true, invalid)).rejects.toThrow(
      "invalid private benchmark",
    );
    expect((await readPerformance(target, otherOwner)).systems).toEqual([]);
    expect(await restore(true)).toMatchObject({
      applied: true,
      counts: { systems: 1, measurements: 1, energy: 1, scenarios: 1 },
    });
    expect(await readPerformance(target, otherOwner)).toEqual(
      await readPerformance(source, owner),
    );
    expect(await restore(true)).toMatchObject({
      skipped: 4,
      counts: { systems: 0, measurements: 0 },
    });
  } finally {
    await first.close();
    await second.close();
  }
}, 30_000);
