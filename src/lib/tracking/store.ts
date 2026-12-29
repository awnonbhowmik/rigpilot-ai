import { randomUUID } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { CatalogSqlReader } from "@/lib/catalog/sql-reader";
import type { PrivateStore } from "@/lib/retailers/quota";
import { buildBudget, purchaseBalance, type Ledger } from "./accounting";
import { buildAcquisition } from "./acquisition";
import { TrackingError } from "./errors";
import { restorePerformance } from "@/lib/performance/private-store";
import {
  alreadyPurchased,
  evaluatePoint,
  pointsFor,
  variantKey,
} from "./history";
import {
  alertData,
  alertPreferences,
  allocationRecord,
  buildData,
  inventoryData,
  privateArchive,
  purchaseData,
  reusable,
  revisionRecord,
  savedAdjustment,
  savedAlert,
  savedBuild,
  savedInventory,
  savedObservation,
  savedPurchase,
  savedWatch,
  type Archive,
  type BuildData,
  type Mutation,
  type SavedBuild,
  type SavedInventory,
  type SavedPurchase,
} from "./model";

export { TrackingError };
function reject(message: string): never {
  throw new TrackingError(message);
}
const json = (value: unknown) => JSON.stringify(value);
const date = (at: Date | string) => new Date(at).toISOString();
const where = (owner: string) => sql`owner_id = ${owner}`;
const status = (
  data: SavedPurchase["data"],
  remaining: number,
  reason: "return" | "cancellation",
) => (remaining ? data.status : reason === "return" ? "returned" : "cancelled");

function reader(db: CatalogSqlReader, owner: string) {
  const scoped = where(owner);
  const rows = async <T extends z.ZodType>(schema: T, statement: SQL) => {
    const response = await db.query<Record<string, unknown>>(statement);
    return response.map(({ updatedAt, purchaseId, ...row }) =>
      schema.parse({
        ...row,
        ...(updatedAt ? { updatedAt: date(updatedAt as Date | string) } : {}),
        ...(purchaseId ? { purchaseId } : {}),
      }),
    );
  };
  const buildRows = sql`SELECT id, configuration AS data, revision, "updatedAt" FROM saved_builds WHERE ${scoped}`;
  const inventoryRows = sql`SELECT id, data, purchase_id AS "purchaseId", updated_at AS "updatedAt" FROM owner_inventory WHERE ${scoped}`;
  const purchaseRows = sql`SELECT id, data, status AS "paymentStatus", updated_at AS "updatedAt" FROM owner_purchase WHERE ${scoped}`;
  const watchRows = sql`SELECT id, data, updated_at AS "updatedAt" FROM owner_watch WHERE ${scoped}`;
  return {
    build: async (id: string) =>
      (await rows(savedBuild, sql`${buildRows} AND id = ${id}`))[0],
    inventory: async (id: string) =>
      (await rows(savedInventory, sql`${inventoryRows} AND id = ${id}`))[0],
    purchase: async (id: string) =>
      (await rows(savedPurchase, sql`${purchaseRows} AND id = ${id}`))[0],
    watch: async (id: string) =>
      (await rows(savedWatch, sql`${watchRows} AND id = ${id}`))[0],
    builds: () =>
      rows(
        savedBuild,
        sql`${buildRows} ORDER BY "updatedAt" DESC, id LIMIT 201`,
      ),
    stock: () =>
      rows(
        savedInventory,
        sql`${inventoryRows} ORDER BY updated_at DESC, id LIMIT 501`,
      ),
    purchases: () =>
      rows(
        savedPurchase,
        sql`${purchaseRows} ORDER BY updated_at DESC, id LIMIT 1001`,
      ),
    watches: () =>
      rows(
        savedWatch,
        sql`${watchRows} ORDER BY updated_at DESC, id LIMIT 301`,
      ),
    revisions: (id?: string) =>
      rows(
        revisionRecord.extend({ buildId: z.uuid() }),
        sql`SELECT build_id AS "buildId", revision, data, updated_at AS "updatedAt"
      FROM build_revision WHERE ${scoped} ${id ? sql`AND build_id = ${id}` : sql``} ORDER BY revision DESC, build_id LIMIT 1001`,
      ),
    observations: () =>
      rows(
        savedObservation,
        sql`SELECT private_id AS id, data, "observedAt" AS "updatedAt" FROM price_observations
      WHERE ${scoped} ORDER BY "observedAt" DESC, private_id LIMIT 3001`,
      ),
    adjustments: (id?: string) =>
      rows(
        savedAdjustment,
        sql`SELECT id, data, updated_at AS "updatedAt" FROM owner_purchase_adjustment
      WHERE ${scoped} ${id ? sql`AND purchase_id = ${id}` : sql``} ORDER BY updated_at DESC, id LIMIT 2001`,
      ),
    allocations: () =>
      rows(
        allocationRecord,
        sql`SELECT build_id AS "buildId", inventory_id AS "inventoryId", quantity
      FROM inventory_allocation WHERE ${scoped} ORDER BY build_id, inventory_id LIMIT 1001`,
      ),
    events: () =>
      rows(
        savedAlert,
        sql`SELECT id, data, updated_at AS "updatedAt" FROM owner_alert
      WHERE ${scoped} AND data->>'status' <> 'dismissed' ORDER BY updated_at DESC, id LIMIT 150`,
      ),
    preferences: async () =>
      alertPreferences.parse(
        (
          await db.query<{ alerts: unknown }>(
            sql`SELECT alerts FROM tracking_preference WHERE ${scoped}`,
          )
        )[0]?.alerts ?? [],
      ),
  };
}
type Read = ReturnType<typeof reader>;

export async function workspace(db: CatalogSqlReader, owner: string) {
  const read = reader(db, owner);
  const [
    builds,
    inventory,
    purchases,
    watches,
    observations,
    adjustments,
    allocations,
    events,
    alerts,
  ] = await Promise.all([
    read.builds(),
    read.stock(),
    read.purchases(),
    read.watches(),
    read.observations(),
    read.adjustments(),
    read.allocations(),
    read.events(),
    read.preferences(),
  ]);
  const loaded = {
    builds,
    inventory,
    purchases,
    watches,
    observations,
    adjustments,
    allocations,
    events,
    alerts,
  };
  if (
    builds.length > 200 ||
    inventory.length > 500 ||
    purchases.length > 1000 ||
    watches.length > 300 ||
    observations.length > 3000 ||
    adjustments.length > 2000 ||
    allocations.length > 1000
  )
    throw new TrackingError(
      "The workspace exceeds its record limits. Contact the database administrator before adding more records.",
    );
  return loaded;
}
export type Workspace = Awaited<ReturnType<typeof workspace>>;
export async function buildHistory(
  db: CatalogSqlReader,
  owner: string,
  id: string,
) {
  const rows = await reader(db, owner).revisions(id);
  if (rows.length > 1000)
    reject("The revision history exceeds the workspace limit.");
  return rows;
}
export async function exportArchive(
  db: CatalogSqlReader,
  owner: string,
): Promise<Archive> {
  const {
    builds,
    inventory,
    purchases,
    watches,
    observations,
    adjustments,
    allocations,
    alerts,
  } = await workspace(db, owner);
  const revisions = await reader(db, owner).revisions();
  return privateArchive.parse({
    version: 1,
    builds,
    revisions,
    inventory,
    purchases,
    watches,
    observations,
    adjustments,
    allocations,
    alerts,
  });
}

async function requireBuild(read: Read, id: string) {
  const build = await read.build(id);
  if (!build) throw new TrackingError("Build not found.", 404);
  return build;
}
async function requirePurchase(read: Read, id: string) {
  const purchase = await read.purchase(id);
  if (!purchase) throw new TrackingError("Purchase not found.", 404);
  return purchase;
}

async function writeBuild(
  db: CatalogSqlReader,
  owner: string,
  id: string,
  data: BuildData,
  revision: number,
  at: string,
) {
  if (revision === 1)
    await db.query(sql`INSERT INTO saved_builds (id, owner_id, configuration, revision, "updatedAt")
      VALUES (${id},${owner},${json(data)}::jsonb,1,${at}::timestamptz)`);
  else
    await db.query(sql`UPDATE saved_builds SET configuration = ${json(data)}::jsonb, revision = ${revision}, "updatedAt" = ${at}::timestamptz
      WHERE ${where(owner)} AND id = ${id}`);
  await db.query(sql`INSERT INTO build_revision (owner_id, build_id, revision, data, updated_at)
    VALUES (${owner},${id},${revision},${json(data)}::jsonb,${at}::timestamptz)`);
}
function stableLockedPart(
  draft: BuildData["draft"],
  prior: BuildData["draft"][number],
) {
  return draft.find(
    ({ part, quantity }) =>
      part.id === prior.part.id &&
      quantity === prior.quantity &&
      json(part) === json(prior.part),
  );
}
function checkEdit(
  before: SavedBuild,
  after: BuildData,
  unlock: string[],
  ledger: Ledger,
) {
  for (const prior of before.data.draft.filter(({ locked }) => locked)) {
    const next = stableLockedPart(after.draft, prior);
    if (!next || (!next.locked && !unlock.includes(prior.part.id)))
      reject(
        "A locked part would change. Save an explicit unlock before replacing that part.",
      );
  }
  const acquisitions = buildAcquisition(
    before.data.draft,
    before.data.settings.options,
    before.id,
    ledger,
  );
  const nextParts = buildAcquisition(
    after.draft,
    after.settings.options,
    undefined,
  ).rows;
  for (const prior of acquisitions.rows) {
    const quantity = Math.min(
      prior.quantity,
      prior.purchased + (prior.assigned ? prior.owned : 0),
    );
    const next = nextParts.find(({ part }) => part.id === prior.part.id);
    if (
      quantity &&
      (!next ||
        next.quantity < quantity ||
        json(next.part) !== json(prior.part))
    )
      reject(
        prior.purchased
          ? "A purchased part would be replaced or reduced. Record any return before changing the build."
          : "An allocated part would be replaced or reduced. Release its allocation first.",
      );
  }
  return buildData.parse(after);
}
function requireMatch(
  prior: { updatedAt: string } | undefined,
  expected: string | undefined,
) {
  if (prior?.updatedAt !== expected)
    reject("This record changed in another session. Reload it before saving.");
}
function requireLimit(count: number, limit: number) {
  if (count >= limit)
    reject("The workspace has reached its limit for this record type.");
}
async function writeAlerts(
  db: CatalogSqlReader,
  owner: string,
  current: Workspace,
  at: string,
) {
  const atTime = Date.parse(at);
  const day = at.slice(0, 10);
  const outcomes: {
    kind: z.output<typeof alertData>["kind"];
    id: string;
    suffix: string;
    message: string;
  }[] = [];
  for (const { id, data } of current.watches.filter(
    ({ data }) => !data.paused,
  )) {
    if (alreadyPurchased(data, current.purchases, current.adjustments))
      continue;
    const point = pointsFor(data, current.observations, []).find(
      (row) => evaluatePoint(data, row, atTime) !== "Outside watch preferences",
    );
    const status = evaluatePoint(data, point, atTime);
    if (status === "Price refresh needed" || status === "Insufficient evidence")
      outcomes.push({
        kind: "refresh",
        id,
        suffix: point?.id ?? "missing",
        message: `${data.component.name.slice(0, 105)} needs a price refresh.`,
      });
    if (!point) continue;
    if (status === "Meets target")
      outcomes.push({
        kind: "target",
        id,
        suffix: point.id,
        message: `${data.component.name.slice(0, 114)} meets your target.`,
      });
    if (
      ["Meets target", "Above target", "Current price recorded"].includes(
        status,
      )
    ) {
      outcomes.push({
        kind: "available",
        id,
        suffix: point.id,
        message: `Eligible stock recorded for ${data.component.name.slice(0, 110)}.`,
      });
      if (
        point.shipping === "confirmed-free" &&
        point.deliveryZip === data.policy.deliveryZip
      )
        outcomes.push({
          kind: "free-delivery",
          id,
          suffix: point.id,
          message: `Free delivery recorded for ${data.component.name.slice(0, 110)}.`,
        });
    }
  }
  for (const build of current.builds.filter(
    ({ data }) => data.status !== "archived",
  )) {
    const budget = buildBudget(build, current);
    if (budget.excessCents !== null && budget.excessCents >= 1)
      outcomes.push({
        kind: "budget",
        id: build.id,
        suffix: String(Math.floor(budget.excessCents / 2500)),
        message: `${build.data.name.slice(0, 100)} has known charges over its budget.`,
      });
  }
  for (const item of current.purchases.filter(({ paymentStatus }) =>
    ["ordered", "shipped"].includes(paymentStatus),
  )) {
    if (Date.parse(day) - Date.parse(item.data.purchasedOn) >= 7 * 86_400_000)
      outcomes.push({
        kind: "outstanding",
        id: item.id,
        suffix: item.paymentStatus,
        message: "A purchase has been outstanding for at least seven days.",
      });
  }
  const settings = new Set(current.alerts);
  for (const { kind, id, suffix, message } of outcomes
    .filter(({ kind }) => settings.has(kind))
    .slice(0, 75)) {
    const data = alertData.parse({
      kind,
      entityId: id,
      status: "unread",
      message,
    });
    await db.query(sql`INSERT INTO owner_alert (owner_id,id,event_key,data,updated_at)
      VALUES (${owner},${randomUUID()},${[kind, id, suffix].join(":")},${json(data)}::jsonb,${at}::timestamptz)
      ON CONFLICT (owner_id,event_key) DO NOTHING`);
  }
  // Maintain bounded deduplication history. Rechecking old observations can only revisit the current qualifying evidence.
  await db.query(sql`DELETE FROM owner_alert WHERE ${where(owner)} AND id IN (
    SELECT id FROM owner_alert WHERE ${where(owner)} ORDER BY updated_at DESC,id OFFSET 2000)`);
}

export async function trackingMutation(
  store: PrivateStore,
  owner: string,
  command: Mutation,
  at = new Date().toISOString(),
) {
  return store.transaction(async (db) => {
    // All inventory, purchase and revision writers share the same transaction lock for this owner.
    await db.query(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${"rigpilot-tracking:" + owner}, 0))`,
    );
    const read = reader(db, owner);
    const scoped = where(owner);
    switch (command.op) {
      case "save-build": {
        const previous = await read.build(command.id);
        if (previous?.revision !== command.expected)
          reject(
            "The build changed in another session. Reload it before saving.",
          );
        let data = command.data;
        if (previous) {
          const [purchases, adjustments, allocations, inventory] =
            await Promise.all([
              read.purchases(),
              read.adjustments(),
              read.allocations(),
              read.stock(),
            ]);
          data = checkEdit(previous, data, command.unlock ?? [], {
            purchases,
            adjustments,
            allocations,
            inventory,
          });
        }
        const revision = (previous?.revision ?? 0) + 1;
        if (!previous) requireLimit((await read.builds()).length, 200);
        requireLimit((await read.revisions()).length, 1000);
        await writeBuild(db, owner, command.id, data, revision, at);
        return { id: command.id, revision };
      }
      case "duplicate-build": {
        const previous = await requireBuild(read, command.id);
        requireLimit((await read.builds()).length, 200);
        requireLimit((await read.revisions()).length, 1000);
        if (await read.build(command.newId))
          reject("This duplicate identifier is already in use.");
        await writeBuild(
          db,
          owner,
          command.newId,
          {
            ...previous.data,
            name: `${previous.data.name.slice(0, 150)} copy`,
            status: "planning",
          },
          1,
          at,
        );
        return { id: command.newId, revision: 1 };
      }
      case "delete-build": {
        const build = await requireBuild(read, command.id);
        if (build.revision !== command.expected)
          reject("This build changed before deletion.");
        await db.query(
          sql`UPDATE owner_purchase SET build_id = NULL, data = data - 'buildId' WHERE ${scoped} AND build_id = ${command.id}`,
        );
        await db.query(sql`UPDATE owner_watch SET data = jsonb_set(data,'{buildIds}', (data->'buildIds') - ${command.id}::text), updated_at = ${at}::timestamptz
          WHERE ${scoped} AND data->'buildIds' ? ${command.id}`);
        await db.query(
          sql`DELETE FROM saved_builds WHERE ${scoped} AND id = ${command.id}`,
        );
        return { ok: true };
      }
      case "save-inventory": {
        const prior = await read.inventory(command.id);
        requireMatch(prior, command.expected);
        const assigned = (await read.allocations())
          .filter(({ inventoryId }) => inventoryId === command.id)
          .reduce((sum, row) => sum + row.quantity, 0);
        if (
          assigned &&
          (!reusable(command.data) ||
            assigned > command.data.quantity ||
            json(prior?.data.hardware) !== json(command.data.hardware))
        )
          reject(
            "Release existing allocations before changing this item's identity, quantity, or availability.",
          );
        if (
          prior?.purchaseId &&
          (command.data.quantity !== prior.data.quantity ||
            json(command.data.hardware) !== json(prior.data.hardware))
        )
          reject("Use the purchase ledger to adjust delivered quantities.");
        if (!prior) requireLimit((await read.stock()).length, 500);
        await writeInventory(
          db,
          owner,
          command.id,
          command.data,
          at,
          prior?.purchaseId,
        );
        return { id: command.id };
      }
      case "allocate": {
        const { buildId, inventoryId, quantity } = command.data;
        const build = await requireBuild(read, buildId);
        const item = await read.inventory(inventoryId);
        if (!item) throw new TrackingError("Inventory item not found.", 404);
        const rows = await read.allocations();
        const existing = rows.find(
          (row) => row.inventoryId === inventoryId && row.buildId === buildId,
        );
        if (!quantity) {
          await db.query(
            sql`DELETE FROM inventory_allocation WHERE ${scoped} AND build_id = ${buildId} AND inventory_id = ${inventoryId}`,
          );
        } else {
          const others = rows
            .filter(
              (row) =>
                row.inventoryId === inventoryId && row.buildId !== buildId,
            )
            .reduce((sum, row) => sum + row.quantity, 0);
          if (
            !reusable(item.data) ||
            others + quantity > item.data.quantity ||
            build.data.status === "archived" ||
            (["reserved", "installed"].includes(item.data.status) &&
              quantity > (existing?.quantity ?? 0))
          )
            reject("The requested units are unavailable for this build.");
          if (!existing) requireLimit(rows.length, 1000);
          await db.query(sql`INSERT INTO inventory_allocation (owner_id,build_id,inventory_id,quantity)
            VALUES (${owner},${buildId},${inventoryId},${quantity})
            ON CONFLICT (owner_id,build_id,inventory_id) DO UPDATE SET quantity = excluded.quantity`);
        }
        return { ok: true };
      }
      case "record-purchase": {
        const prior = await read.purchase(command.id);
        if (prior) {
          if (json(prior.data) !== json(command.data))
            reject(
              "This purchase identifier already belongs to another record.",
            );
          return { id: command.id };
        }
        if (command.data.buildId)
          await requireBuild(read, command.data.buildId);
        requireLimit((await read.purchases()).length, 1000);
        await insertPurchase(
          db,
          owner,
          command.id,
          command.data,
          command.data.status,
          at,
        );
        return { id: command.id };
      }
      case "purchase-status": {
        const row = await requirePurchase(read, command.id);
        if (row.paymentStatus === command.status) return { id: row.id };
        const progression = [
          "planned",
          "ordered",
          "shipped",
          "delivered",
          "installed",
        ];
        if (
          progression.indexOf(row.paymentStatus) < 0 ||
          progression.indexOf(command.status) <=
            progression.indexOf(row.paymentStatus)
        )
          reject("Choose a forward purchase status or record an adjustment.");
        const checked = purchaseData.safeParse({
          ...row.data,
          status: command.status,
          shippingCents:
            row.data.shippingCents ?? command.shippingCents ?? null,
          taxCents: row.data.taxCents ?? command.taxCents ?? null,
        });
        if (!checked.success)
          reject(
            "Enter the actual tax and shipping before recording a paid status.",
          );
        const next = checked.data;
        await db.query(sql`UPDATE owner_purchase SET status = ${command.status}, data = ${json(next)}::jsonb,
          updated_at = ${at}::timestamptz WHERE ${scoped} AND id = ${row.id}`);
        return { id: row.id };
      }
      case "intake": {
        const row = await requirePurchase(read, command.id);
        const stock = await read.stock();
        const existing = stock.find(({ purchaseId }) => purchaseId === row.id);
        if (existing) return { id: existing.id };
        const { remainingUnits } = purchaseBalance(
          row,
          await read.adjustments(row.id),
        );
        if (
          !["delivered", "installed"].includes(row.paymentStatus) ||
          !remainingUnits
        )
          reject("Only retained delivered units can be added to inventory.");
        requireLimit(stock.length, 500);
        const id = randomUUID();
        await writeInventory(
          db,
          owner,
          id,
          {
            hardware: row.data.hardware,
            quantity: remainingUnits,
            condition: row.data.condition,
            unitCostCents: row.data.unitPriceCents,
            acquisitionDate: row.data.purchasedOn,
            status: "available",
            reusable: true,
            notes: "",
          },
          at,
          row.id,
        );
        return { id };
      }
      case "adjust-purchase": {
        const row = await requirePurchase(read, command.data.purchaseId);
        const adjustments = await read.adjustments();
        const existing = adjustments.find(({ id }) => id === command.id);
        if (existing) {
          if (json(existing.data) !== json(command.data))
            reject("This adjustment identifier is already in use.");
          return { id: row.id };
        }
        const balance = purchaseBalance(row, adjustments);
        if (
          command.data.quantity > balance.remainingUnits ||
          command.data.refundCents > balance.actualCents ||
          (command.data.reason === "return"
            ? !["delivered", "installed"].includes(row.paymentStatus)
            : !["planned", "ordered", "shipped"].includes(row.paymentStatus))
        )
          reject(
            "The adjustment exceeds the recorded balance or conflicts with the purchase status.",
          );
        requireLimit(adjustments.length, 2000);
        const remaining = balance.remainingUnits - command.data.quantity;
        const stocked = (await read.stock()).find(
          ({ purchaseId }) => purchaseId === row.id,
        );
        if (stocked) {
          const assigned = (await read.allocations())
            .filter(({ inventoryId }) => inventoryId === stocked.id)
            .reduce((sum, entry) => sum + entry.quantity, 0);
          if (assigned > remaining)
            reject(
              "Release the returned inventory units from their build assignments first.",
            );
          await writeInventory(
            db,
            owner,
            stocked.id,
            {
              ...stocked.data,
              quantity: remaining,
              status: remaining ? stocked.data.status : "retired",
            },
            at,
            row.id,
          );
        }
        await db.query(sql`INSERT INTO owner_purchase_adjustment (owner_id,id,purchase_id,data,updated_at)
          VALUES (${owner},${command.id},${row.id},${json(command.data)}::jsonb,${at}::timestamptz)`);
        await db.query(sql`UPDATE owner_purchase SET status = ${status(row.data, remaining, command.data.reason)},
          updated_at = ${at}::timestamptz WHERE ${scoped} AND id = ${row.id}`);
        return { id: row.id };
      }
      case "save-watch": {
        const prior = await read.watch(command.id);
        requireMatch(prior, command.expected);
        for (const buildId of command.data.buildIds)
          await requireBuild(read, buildId);
        const available = await read.watches();
        const key = variantKey(command.data.component);
        if (
          available.some(
            ({ data, id }) =>
              id !== command.id && variantKey(data.component) === key,
          )
        )
          reject("This exact part is already watched.");
        if (!prior) requireLimit(available.length, 300);
        await writeWatch(db, owner, command.id, command.data, at);
        return { id: command.id };
      }
      case "delete-watch": {
        requireMatch(await read.watch(command.id), command.expected);
        await db.query(
          sql`DELETE FROM owner_watch WHERE ${scoped} AND id = ${command.id}`,
        );
        return { ok: true };
      }
      case "observe": {
        if (Date.parse(command.data.observedAt) > Date.parse(at))
          reject("An observation cannot be dated in the future.");
        const observations = await read.observations();
        const exists = observations.find(({ id }) => id === command.id);
        if (!exists) requireLimit(observations.length, 3000);
        else if (json(exists.data) !== json(command.data))
          reject("This observation identifier is already in use.");
        await writeObservation(db, owner, command.id, command.data);
        return { id: command.id };
      }
      case "alert-preferences":
        await writePreferences(db, owner, command.alerts);
        return { ok: true };
      case "evaluate-alerts":
        await writeAlerts(db, owner, await workspace(db, owner), at);
        return { ok: true };
      case "alert-status":
        await db.query(sql`UPDATE owner_alert SET data = jsonb_set(data,'{status}',to_jsonb(${command.status}::text))
          WHERE ${scoped} AND id = ${command.id}`);
        return { ok: true };
      case "clear-alerts":
        await db.query(sql`UPDATE owner_alert SET data = jsonb_set(data,'{status}','"dismissed"')
          WHERE ${scoped} AND data->>'status' <> 'dismissed'`);
        return { ok: true };
      case "preview-import":
      case "import": {
        const apply = command.op === "import";
        const tracking = await importArchive(db, owner, command.archive, apply);
        if (command.archive.version === 1) return tracking;
        const restored = await restorePerformance(
          db,
          owner,
          command.archive.performance,
          apply,
          {
            builds: new Set(command.archive.builds.map(({ id }) => id)),
            inventory: new Set(command.archive.inventory.map(({ id }) => id)),
          },
        );
        return {
          ...tracking,
          counts: { ...tracking.counts, ...restored.counts },
          skipped: tracking.skipped + restored.skipped,
        };
      }
    }
  });
}

async function writeInventory(
  db: CatalogSqlReader,
  owner: string,
  id: string,
  data: SavedInventory["data"],
  at: string,
  purchaseId?: string,
) {
  await db.query(sql`INSERT INTO owner_inventory (owner_id,id,purchase_id,data,updated_at)
    VALUES (${owner},${id},${purchaseId ?? null},${json(inventoryData.parse(data))}::jsonb,${at}::timestamptz)
    ON CONFLICT (owner_id,id) DO UPDATE SET data = excluded.data, updated_at = GREATEST(excluded.updated_at, owner_inventory.updated_at + interval '1 millisecond')`);
}
async function insertPurchase(
  db: CatalogSqlReader,
  owner: string,
  id: string,
  data: SavedPurchase["data"],
  paymentStatus: string,
  at: string,
) {
  await db.query(sql`INSERT INTO owner_purchase (owner_id,id,build_id,status,data,updated_at)
    VALUES (${owner},${id},${data.buildId ?? null},${paymentStatus},${json(data)}::jsonb,${at}::timestamptz)`);
}
async function writeWatch(
  db: CatalogSqlReader,
  owner: string,
  id: string,
  data: Workspace["watches"][number]["data"],
  at: string,
) {
  await db.query(sql`INSERT INTO owner_watch (owner_id,id,component_key,data,updated_at)
    VALUES (${owner},${id},${variantKey(data.component)},${json(data)}::jsonb,${at}::timestamptz)
    ON CONFLICT (owner_id,id) DO UPDATE SET data = excluded.data, component_key = excluded.component_key, updated_at = GREATEST(excluded.updated_at, owner_watch.updated_at + interval '1 millisecond')`);
}
async function writeObservation(
  db: CatalogSqlReader,
  owner: string,
  id: string,
  data: Workspace["observations"][number]["data"],
) {
  await db.query(sql`INSERT INTO price_observations ("retailerId","priceCents","observedAt",owner_id,private_id,component_key,data)
    VALUES (${data.retailerId},${data.itemCents},${data.observedAt}::timestamptz,${owner},${id},${variantKey(data.component)},${json(data)}::jsonb)
    ON CONFLICT (owner_id,private_id) DO NOTHING`);
}
async function writePreferences(
  db: CatalogSqlReader,
  owner: string,
  settings: Workspace["alerts"],
) {
  await db.query(sql`INSERT INTO tracking_preference (owner_id,alerts) VALUES (${owner},${json(settings)}::jsonb)
    ON CONFLICT (owner_id) DO UPDATE SET alerts = excluded.alerts`);
}

async function importArchive(
  db: CatalogSqlReader,
  owner: string,
  archive: Archive,
  apply: boolean,
) {
  const existing = await exportArchive(db, owner);
  const byId = <T extends { id: string }>(incoming: T[], previous: T[]) => {
    if (new Set(incoming.map(({ id }) => id)).size !== incoming.length)
      reject("The file contains duplicate record identifiers.");
    const seen = new Set(previous.map(({ id }) => id));
    return incoming.filter(({ id }) => !seen.has(id));
  };
  const builds = byId(archive.builds, existing.builds);
  const inventory = byId(archive.inventory, existing.inventory);
  const purchases = byId(archive.purchases, existing.purchases);
  const adjustments = byId(archive.adjustments, existing.adjustments);
  const observations = byId(archive.observations, existing.observations);
  const knownWatches = new Set(
    existing.watches.map(({ data }) => variantKey(data.component)),
  );
  const watches = byId(archive.watches, existing.watches).filter(
    ({ data }) => !knownWatches.has(variantKey(data.component)),
  );
  if (
    new Set(watches.map(({ data }) => variantKey(data.component))).size !==
    watches.length
  )
    reject("The file repeats a watched product.");
  const newBuilds = new Map(builds.map((row) => [row.id, row]));
  const newPurchases = new Map(purchases.map((row) => [row.id, row]));
  const newInventory = new Map(inventory.map((row) => [row.id, row]));
  const revisions = archive.revisions.filter(({ buildId }) =>
    newBuilds.has(buildId),
  );
  const allocations = archive.allocations.filter(
    ({ buildId, inventoryId }) =>
      newBuilds.has(buildId) && newInventory.has(inventoryId),
  );
  if (
    new Set(revisions.map(({ buildId, revision }) => `${buildId}:${revision}`))
      .size !== revisions.length ||
    new Set(
      allocations.map(
        ({ buildId, inventoryId }) => `${buildId}:${inventoryId}`,
      ),
    ).size !== allocations.length
  )
    reject("The file repeats a revision or inventory allocation.");
  const importedAdjustments = adjustments.filter(({ data }) =>
    newPurchases.has(data.purchaseId),
  );
  const total = {
    builds: builds.length,
    inventory: inventory.length,
    purchases: purchases.length,
    adjustments: importedAdjustments.length,
    observations: observations.length,
    watches: watches.length,
    allocations: allocations.length,
    revisions: revisions.length,
  };
  const skipped = Object.entries(total).reduce(
    (sum, [key, count]) =>
      sum + archive[key as keyof typeof total].length - count,
    0,
  );
  for (const row of builds) {
    const history = revisions.filter(({ buildId }) => buildId === row.id);
    if (
      !history.some(
        ({ revision, data }) =>
          revision === row.revision && json(data) === json(row.data),
      ) ||
      history.some(({ revision }) => revision > row.revision)
    )
      reject(
        "An imported build is missing its current revision or has inconsistent revision history.",
      );
  }
  for (const row of purchases) {
    const rows = importedAdjustments.filter(
      ({ data }) => data.purchaseId === row.id,
    );
    const balance = purchaseBalance(row, rows);
    if (
      balance.remainingUnits < 0 ||
      balance.actualCents < 0 ||
      (row.data.status === "planned" && balance.refundCents > 0) ||
      (row.paymentStatus === "returned" || row.paymentStatus === "cancelled"
        ? balance.remainingUnits !== 0 || !rows.length
        : row.paymentStatus !== row.data.status || !balance.remainingUnits)
    )
      reject("An imported purchase has an invalid adjustment balance.");
    if (
      row.data.buildId &&
      !archive.builds.some(({ id }) => id === row.data.buildId)
    )
      reject("An imported purchase references a build missing from the file.");
  }
  const intakeIds = new Set<string>();
  for (const row of inventory) {
    const used = allocations
      .filter(({ inventoryId }) => inventoryId === row.id)
      .reduce((sum, allocation) => sum + allocation.quantity, 0);
    if (used > row.data.quantity || (used && !reusable(row.data)))
      reject("An imported inventory item is overallocated or unavailable.");
    if (!row.purchaseId) continue;
    const parent = newPurchases.get(row.purchaseId);
    if (
      !parent ||
      intakeIds.has(parent.id) ||
      !["delivered", "installed"].includes(parent.data.status) ||
      json(parent.data.hardware) !== json(row.data.hardware) ||
      purchaseBalance(parent, importedAdjustments).remainingUnits !==
        row.data.quantity
    )
      reject(
        "An imported intake has an invalid purchase link or quantity. Import its original purchase in the same file.",
      );
    intakeIds.add(parent.id);
  }
  privateArchive.parse({
    ...existing,
    builds: [...existing.builds, ...builds],
    revisions: [...existing.revisions, ...revisions],
    purchases: [...existing.purchases, ...purchases],
    adjustments: [...existing.adjustments, ...importedAdjustments],
    inventory: [...existing.inventory, ...inventory],
    watches: [...existing.watches, ...watches],
    allocations: [...existing.allocations, ...allocations],
    observations: [...existing.observations, ...observations],
  });
  if (!apply) return { counts: total, skipped, applied: false };
  if (Object.values(total).reduce((sum, count) => sum + count, 0) > 500)
    reject(
      "Import no more than 500 new records per batch. Keep each new build or purchase with its dependent records.",
    );
  for (const { id, data, revision, updatedAt } of builds) {
    await db.query(sql`INSERT INTO saved_builds (id, owner_id, configuration, revision, "updatedAt")
      VALUES (${id},${owner},${json(data)}::jsonb,${revision},${updatedAt}::timestamptz)`);
  }
  for (const { buildId, data, revision, updatedAt } of revisions) {
    await db.query(sql`INSERT INTO build_revision (owner_id,build_id,revision,data,updated_at)
      VALUES (${owner},${buildId},${revision},${json(data)}::jsonb,${updatedAt}::timestamptz)`);
  }
  for (const { id, data, paymentStatus, updatedAt } of purchases)
    await insertPurchase(
      db,
      owner,
      id,
      {
        ...data,
        buildId:
          data.buildId && newBuilds.has(data.buildId)
            ? data.buildId
            : undefined,
      },
      paymentStatus,
      updatedAt,
    );
  for (const { id, data, updatedAt } of importedAdjustments) {
    await db.query(sql`INSERT INTO owner_purchase_adjustment (owner_id,id,purchase_id,data,updated_at)
      VALUES (${owner},${id},${data.purchaseId},${json(data)}::jsonb,${updatedAt}::timestamptz)`);
  }
  for (const { id, data, updatedAt, purchaseId } of inventory)
    await writeInventory(db, owner, id, data, updatedAt, purchaseId);
  for (const { buildId, inventoryId, quantity } of allocations) {
    await db.query(sql`INSERT INTO inventory_allocation (owner_id,build_id,inventory_id,quantity)
      VALUES (${owner},${buildId},${inventoryId},${quantity})`);
  }
  for (const { id, data, updatedAt } of watches)
    await writeWatch(
      db,
      owner,
      id,
      {
        ...data,
        buildIds: data.buildIds.filter((buildId) => newBuilds.has(buildId)),
      },
      updatedAt,
    );
  for (const { id, data } of observations)
    await writeObservation(db, owner, id, data);
  if (!existing.alerts.length && archive.alerts.length)
    await writePreferences(db, owner, archive.alerts);
  return { counts: total, skipped, applied: true };
}
