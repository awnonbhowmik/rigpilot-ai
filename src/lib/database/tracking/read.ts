import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";
import { TrackingError } from "@/features/owner/model/errors";
import {
  alertPreferences,
  allocationRecord,
  privateArchive,
  revisionRecord,
  savedAdjustment,
  savedAlert,
  savedBuild,
  savedInventory,
  savedObservation,
  savedPurchase,
  savedWatch,
  type Archive,
} from "@/features/owner/model/model";

const date = (at: Date | string) => new Date(at).toISOString();
export const where = (owner: string) => sql`owner_id = ${owner}`;

export function reader(db: CatalogSqlReader, owner: string) {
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
export type Read = ReturnType<typeof reader>;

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
    throw new TrackingError(
      "The revision history exceeds the workspace limit.",
    );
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
