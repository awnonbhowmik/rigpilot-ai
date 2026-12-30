import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";
import type { PrivateStore } from "@/lib/retailers/quota";
import { TrackingError } from "@/features/owner/model/errors";
import { benchmarkSchema, componentSchema } from "@/schemas/domain";
import type { Benchmark } from "@/types/domain";
import { curatedParts } from "@/features/catalog/model/curated";
import { aggregate } from "./statistics";
import {
  privatePerformance,
  systemMutation,
  type SystemMeasurement,
  type SystemProfile,
  type PerformanceWorkspace,
} from "./private-model";

const serialized = (data: unknown) => JSON.stringify(data);
function refuse(message: string): never {
  throw new TrackingError(message);
}
const tables = {
  "save-system": sql.identifier("owner_system"),
  "save-energy": sql.identifier("owner_energy"),
  "save-scenario": sql.identifier("owner_ownership"),
};

export async function readPerformance(db: CatalogSqlReader, owner: string) {
  const [systems, energy, scenarios, measurements] = await Promise.all([
    db.query(sql`SELECT s.id, s.revision, s.data, s.build_id,
      coalesce((SELECT jsonb_agg(i.inventory_id ORDER BY i.inventory_id) FROM owner_system_inventory i WHERE i.owner_id=s.owner_id AND i.system_id=s.id), '[]'::jsonb) AS links
      FROM owner_system s WHERE s.owner_id=${owner} ORDER BY s.updated_at DESC, s.id LIMIT 51`),
    db.query(
      sql`SELECT id, revision, data FROM owner_energy WHERE owner_id=${owner} ORDER BY updated_at DESC, id LIMIT 51`,
    ),
    db.query(
      sql`SELECT id, revision, data FROM owner_ownership WHERE owner_id=${owner} ORDER BY updated_at DESC, id LIMIT 51`,
    ),
    db.query(
      sql`SELECT id, system_id AS "systemId", data FROM personal_benchmark WHERE owner_id=${owner} ORDER BY created_at DESC, id LIMIT 301`,
    ),
  ]);
  return privatePerformance.parse({
    energy,
    scenarios,
    measurements,
    systems: systems.map(({ id, revision, data, build_id, links }) => ({
      id,
      revision,
      data: {
        ...(data as SystemProfile),
        buildId: build_id ?? undefined,
        inventoryIds: links,
      },
    })),
  });
}

async function checkBuild(db: CatalogSqlReader, owner: string, id?: string) {
  if (!id) return;
  if (
    !(
      await db.query(
        sql`SELECT id FROM saved_builds WHERE owner_id=${owner} AND id=${id}`,
      )
    ).length
  )
    refuse("Choose a saved build in this workspace.");
}
async function checkInventory(
  db: CatalogSqlReader,
  owner: string,
  id: string,
  data: SystemProfile,
) {
  await db.query(
    sql`DELETE FROM owner_system_inventory WHERE owner_id=${owner} AND system_id=${id}`,
  );
  for (const inventoryId of data.inventoryIds) {
    if (
      !(
        await db.query(
          sql`SELECT id FROM owner_inventory WHERE owner_id=${owner} AND id=${inventoryId}`,
        )
      ).length
    )
      refuse("Choose inventory from this workspace.");
    if (
      (
        await db.query(
          sql`SELECT inventory_id FROM owner_system_inventory WHERE owner_id=${owner} AND inventory_id=${inventoryId}`,
        )
      ).length
    )
      refuse("That inventory entry is already linked to a different system.");
    await db.query(
      sql`INSERT INTO owner_system_inventory (owner_id,system_id,inventory_id) VALUES (${owner},${id},${inventoryId})`,
    );
  }
}

function ownerMeasurement(
  id: string,
  system: SystemProfile,
  row: SystemMeasurement,
  at: string,
): Benchmark {
  if (Date.parse(row.measuredAt) > Date.parse(at))
    refuse("Enter a measurement date in the past.");
  const relevant =
    row.device === "cpu"
      ? system.cpu
      : row.device === "gpu"
        ? system.gpu
        : undefined;
  if (["cpu", "gpu"].includes(row.device) && !relevant)
    refuse(
      "Record the measured processor or graphics hardware on the system first.",
    );
  if (system.os && system.os !== row.protocol.os)
    refuse("The measurement operating system differs from the saved system.");
  const distribution = aggregate(row.samples);
  const identity = relevant ?? {
    key: row.systemId,
    kind: row.device,
    manufacturer: system.manufacturer ?? "Owner supplied",
    model: system.model ?? system.name,
    platform:
      system.device === "laptop" ? ("mobile" as const) : ("desktop" as const),
    scope: "owner-described" as const,
  };
  return benchmarkSchema.parse({
    componentId: relevant?.catalogId ?? id,
    suite: row.suite,
    version: row.version,
    workload: row.workload,
    score: distribution.median,
    unit: row.unit,
    source: {
      provider: "owner-benchmark",
      reference: id,
      mode: "user",
      retrievedAt: at,
    },
    evidence: {
      id,
      classification: row.classification,
      identity,
      protocol: row.protocol,
      distribution,
      firstTestAt: row.measuredAt,
      lastTestAt: row.measuredAt,
      dataRevision: "owner-1",
      scopeWatts:
        row.measuredWallWatts === undefined
          ? undefined
          : {
              watts: row.measuredWallWatts,
              scope: "system-ac",
              workload: row.protocol.test,
            },
    },
  });
}

async function checkIdentities(db: CatalogSqlReader, system: SystemProfile) {
  for (const identity of [system.cpu, system.gpu]) {
    if (!identity?.catalogId) continue;
    const pinned = curatedParts.find(({ id }) => id === identity.catalogId);
    const [row] = pinned
      ? []
      : await db.query<{ specification: unknown }>(
          sql`SELECT specification FROM catalog_components WHERE id=${identity.catalogId}`,
        );
    const part = pinned ?? componentSchema.safeParse(row?.specification).data;
    if (
      !part ||
      part.kind !== identity.kind ||
      part.name !== identity.model ||
      identity.platform !== "desktop" ||
      (part.kind === "gpu" && part.memoryGiB !== identity.vramGiB)
    )
      refuse(
        "The supplied measured identity does not match the exact catalog model.",
      );
  }
}

export async function restorePerformance(
  db: CatalogSqlReader,
  owner: string,
  archive: PerformanceWorkspace,
  apply: boolean,
  links: { builds: Set<string>; inventory: Set<string> },
) {
  const existing = await readPerformance(db, owner);
  const added = <T extends { id: string }>(
    incoming: T[],
    saved: T[],
    limit: number,
  ) => {
    if (new Set(incoming.map(({ id }) => id)).size !== incoming.length)
      refuse("The performance archive repeats record identifiers.");
    const previous = new Set(saved.map(({ id }) => id));
    const rows = incoming.filter(({ id }) => !previous.has(id));
    if (saved.length + rows.length > limit)
      refuse("The restored performance records exceed workspace limits.");
    return rows;
  };
  const systems = added(archive.systems, existing.systems, 50);
  const scopes = new Map(
    [...existing.systems, ...systems].map(({ id, data }) => [id, data]),
  );
  const measurements = added(archive.measurements, existing.measurements, 300);
  const energy = added(archive.energy, existing.energy, 50);
  const scenarios = added(archive.scenarios, existing.scenarios, 50);
  const at = new Date().toISOString();
  const assigned = new Set(
    existing.systems.flatMap(({ data }) => data.inventoryIds),
  );
  for (const { id, data, revision } of systems) {
    if (
      (data.buildId && !links.builds.has(data.buildId)) ||
      data.inventoryIds.some(
        (inventoryId) =>
          !links.inventory.has(inventoryId) || assigned.has(inventoryId),
      )
    )
      refuse(
        "Include the linked build and unassigned inventory in the same archive.",
      );
    data.inventoryIds.forEach((inventoryId) => assigned.add(inventoryId));
    await checkIdentities(db, data);
    if (!apply) continue;
    await db.query(sql`INSERT INTO owner_system (owner_id,id,revision,build_id,data,updated_at)
      VALUES (${owner},${id},${revision},${data.buildId ?? null},${serialized(data)}::jsonb,${at}::timestamptz)`);
    await checkInventory(db, owner, id, data);
  }
  for (const { id, systemId, data } of measurements) {
    const system = scopes.get(systemId);
    const evidence = data.evidence;
    if (
      !system ||
      !evidence ||
      evidence.id !== id ||
      data.source.reference !== id ||
      data.source.mode !== "user" ||
      data.source.provider !== "owner-benchmark" ||
      evidence.protocol.basis !== "controlled" ||
      !["owner-measured", "owner-estimate"].includes(evidence.classification) ||
      Date.parse(evidence.lastTestAt) > Date.parse(at) ||
      (evidence.scopeWatts && evidence.classification !== "owner-measured")
    )
      refuse(
        "The archive contains an invalid private benchmark or system reference.",
      );
    const identity =
      evidence.identity.kind === "cpu"
        ? system.cpu
        : evidence.identity.kind === "gpu"
          ? system.gpu
          : undefined;
    const componentId =
      identity?.catalogId === data.componentId &&
      identity.model === evidence.identity.model &&
      identity.platform === evidence.identity.platform
        ? data.componentId
        : id;
    if (apply)
      await db.query(sql`INSERT INTO personal_benchmark (owner_id,id,system_id,data,created_at)
      VALUES (${owner},${id},${systemId},${serialized({ ...data, componentId, source: { provider: "owner-benchmark", reference: id, mode: "user", retrievedAt: data.source.retrievedAt } })}::jsonb,${at}::timestamptz)`);
  }
  if (apply) {
    for (const { id, revision, data } of energy)
      await db.query(sql`INSERT INTO owner_energy (owner_id,id,revision,data,updated_at)
      VALUES (${owner},${id},${revision},${serialized(data)}::jsonb,${at}::timestamptz)`);
    for (const { id, revision, data } of scenarios) {
      const scoped = {
        ...data,
        buildId:
          data.buildId && links.builds.has(data.buildId)
            ? data.buildId
            : undefined,
        systemId:
          data.systemId && scopes.has(data.systemId)
            ? data.systemId
            : undefined,
      };
      await db.query(sql`INSERT INTO owner_ownership (owner_id,id,revision,data,updated_at)
        VALUES (${owner},${id},${revision},${serialized(scoped)}::jsonb,${at}::timestamptz)`);
    }
  }
  const counts = {
    systems: systems.length,
    measurements: measurements.length,
    energy: energy.length,
    scenarios: scenarios.length,
  };
  const skipped =
    archive.systems.length +
    archive.measurements.length +
    archive.energy.length +
    archive.scenarios.length -
    Object.values(counts).reduce((sum, count) => sum + count, 0);
  return { counts, skipped };
}

export async function savePerformance(
  store: PrivateStore,
  owner: string,
  raw: unknown,
  at = new Date().toISOString(),
) {
  const command = systemMutation.parse(raw);
  return store.transaction(async (db) => {
    await db.query(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${"rigpilot-tracking:" + owner}, 0))`,
    );
    if (command.op === "save-benchmarks") {
      const current = await readPerformance(db, owner);
      if (current.measurements.length + command.rows.length > 300)
        refuse("The private measurement limit has been reached.");
      for (const row of command.rows) {
        const system = current.systems.find(({ id }) => id === row.systemId);
        if (!system) refuse("Choose an existing system in this workspace.");
        const already = current.measurements.some(
          ({ systemId, data }) =>
            systemId === row.systemId &&
            data.suite === row.suite &&
            data.version === row.version &&
            data.evidence?.identity.kind === row.device &&
            data.evidence?.firstTestAt === row.measuredAt &&
            serialized(data.evidence.protocol) === serialized(row.protocol),
        );
        if (already)
          refuse(
            "This measurement is already recorded for that system and protocol.",
          );
        const id = randomUUID();
        const data = ownerMeasurement(id, system.data, row, at);
        await db.query(sql`INSERT INTO personal_benchmark (owner_id,id,system_id,data,created_at)
          VALUES (${owner},${id},${row.systemId},${serialized(data)}::jsonb,${at}::timestamptz)`);
        current.measurements.push({ id, systemId: row.systemId, data });
      }
      return { saved: command.rows.length };
    }
    if (command.op === "delete-system") {
      const removed =
        await db.query(sql`DELETE FROM owner_system WHERE owner_id=${owner} AND id=${command.id}
        AND revision=${command.expected} RETURNING id`);
      if (!removed.length) refuse("The system changed since it was opened.");
      return { saved: 0 };
    }
    const table = tables[command.op];
    const [current] = await db.query<{ revision: number }>(
      sql`SELECT revision FROM ${table} WHERE owner_id=${owner} AND id=${command.id}`,
    );
    if (current?.revision !== command.expected)
      refuse("This record changed in another session. Reload before saving.");
    if (
      !current &&
      (
        await db.query(
          sql`SELECT id FROM ${table} WHERE owner_id=${owner} LIMIT 50`,
        )
      ).length >= 50
    )
      refuse("The workspace has reached its record limit.");
    const revision = (current?.revision ?? 0) + 1;
    if (command.op === "save-system" || command.op === "save-scenario")
      await checkBuild(db, owner, command.data.buildId);
    if (
      command.op === "save-scenario" &&
      command.data.systemId &&
      !(
        await db.query(
          sql`SELECT id FROM owner_system WHERE owner_id=${owner} AND id=${command.data.systemId}`,
        )
      ).length
    )
      refuse("Choose an existing system in this workspace.");
    if (command.op === "save-system") {
      await checkIdentities(db, command.data);
      await db.query(sql`INSERT INTO owner_system (owner_id,id,revision,build_id,data,updated_at)
        VALUES (${owner},${command.id},${revision},${command.data.buildId ?? null},${serialized(command.data)}::jsonb,${at}::timestamptz)
        ON CONFLICT (owner_id,id) DO UPDATE SET revision=excluded.revision, build_id=excluded.build_id, data=excluded.data, updated_at=excluded.updated_at`);
      await checkInventory(db, owner, command.id, command.data);
    } else {
      await db.query(sql`INSERT INTO ${table} (owner_id,id,revision,data,updated_at)
        VALUES (${owner},${command.id},${revision},${serialized(command.data)}::jsonb,${at}::timestamptz)
        ON CONFLICT (owner_id,id) DO UPDATE SET revision=excluded.revision, data=excluded.data, updated_at=excluded.updated_at`);
    }
    return { id: command.id, revision };
  });
}
