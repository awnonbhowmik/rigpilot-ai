import { sql } from "drizzle-orm";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";

export const roleNames = {
  catalog: "rigpilot_catalog_reader",
  runtime: "rigpilot_private_runtime",
} as const;

const readAndWrite = ["SELECT", "INSERT", "UPDATE", "DELETE"] as const;
const insert = ["SELECT", "INSERT"] as const;
export const tableGrants = {
  catalog: {
    catalog_components: ["SELECT"],
    benchmark_aggregate: ["SELECT"],
  },
  runtime: {
    authorized_owner: ["SELECT"],
    catalog_components: ["SELECT"],
    auth_user: readAndWrite,
    auth_session: readAndWrite,
    auth_account: readAndWrite,
    auth_verification: readAndWrite,
    retailer_control: ["SELECT"],
    retailer_usage_window: ["SELECT", "INSERT", "UPDATE"],
    retailer_reservation: insert,
    retailer_search_cache: readAndWrite,
    owner_build_offer: readAndWrite,
    ai_control: ["SELECT"],
    ai_request: ["SELECT", "INSERT", "DELETE"],
    saved_builds: readAndWrite,
    build_revision: insert,
    owner_inventory: ["SELECT", "INSERT", "UPDATE"],
    inventory_allocation: readAndWrite,
    owner_purchase: ["SELECT", "INSERT", "UPDATE"],
    owner_purchase_adjustment: insert,
    owner_watch: readAndWrite,
    price_observations: insert,
    owner_alert: readAndWrite,
    tracking_preference: ["SELECT", "INSERT", "UPDATE"],
    owner_system: readAndWrite,
    owner_system_inventory: ["SELECT", "INSERT", "DELETE"],
    personal_benchmark: insert,
    owner_energy: ["SELECT", "INSERT", "UPDATE"],
    owner_ownership: ["SELECT", "INSERT", "UPDATE"],
  },
} as const;

const runtimeColumnUpdates = {
  retailer_control: [
    "enabled",
    "cache_seconds",
    "preferences",
    "cooldown_until",
  ],
  ai_control: ["enabled", "cooldown_until"],
  ai_request: ["finished_at"],
} as const;
export const requiredIndexes = [
  "auth_session_expiry_idx",
  "catalog_components_category_name_idx",
  "retailer_search_cache_lease_idx",
  "ai_request_provider_time",
  "saved_builds_owner_recent",
  "inventory_allocation_inventory",
  "price_observations_private_lookup",
  "benchmark_by_component",
  "personal_benchmark_by_system",
] as const;
export type RoleKind = keyof typeof roleNames;

export async function roleCapabilities(
  db: CatalogSqlReader,
  kind: RoleKind,
  role?: string,
) {
  const subject = role ? sql`${role}::name` : sql`current_user`;
  const grants = Object.entries(tableGrants[kind]).flatMap(
    ([table, privileges]) =>
      privileges.map((privilege) => sql`(${table}::text, ${privilege}::text)`),
  );
  const [missing, flags] = await Promise.all([
    db.query<{ table_name: string; privilege: string }>(sql`
      SELECT t.table_name, t.privilege FROM (VALUES ${sql.join(grants, sql`, `)}) t(table_name, privilege)
      WHERE NOT coalesce(has_table_privilege(${subject}, to_regclass('public.' || t.table_name), t.privilege), false)
      ORDER BY t.table_name, t.privilege
    `),
    db.query<{
      can_create: boolean;
      schema_usage: boolean;
      sequence_usage: boolean;
      column_update: boolean;
    }>(sql`SELECT
      has_schema_privilege(${subject}, 'public', 'CREATE') OR has_database_privilege(${subject}, current_database(), 'CREATE') AS can_create,
      has_schema_privilege(${subject}, 'public', 'USAGE') AS schema_usage,
      coalesce(has_sequence_privilege(${subject}, to_regclass('public.price_observations_id_seq'), 'USAGE'), false) AS sequence_usage,
      ${
        kind === "runtime"
          ? sql.join(
              Object.entries(runtimeColumnUpdates).flatMap(([table, columns]) =>
                columns.map(
                  (column) =>
                    sql`coalesce(has_column_privilege(${subject}, to_regclass(${"public." + table}), ${column}, 'UPDATE'), false)`,
                ),
              ),
              sql` AND `,
            )
          : sql`true`
      } AS column_update`),
  ]);
  return { missing, ...flags[0] };
}

export async function applyRolePolicy(db: CatalogSqlReader, kind: RoleKind) {
  const login = sql.identifier(roleNames[kind]);
  await db.query(sql`GRANT USAGE ON SCHEMA public TO ${login}`);
  for (const [table, privileges] of Object.entries(tableGrants[kind])) {
    await db.query(
      sql`GRANT ${sql.raw(privileges.join(", "))} ON TABLE public.${sql.identifier(table)} TO ${login}`,
    );
  }
  if (kind === "runtime") {
    for (const [table, columns] of Object.entries(runtimeColumnUpdates)) {
      await db.query(sql`GRANT UPDATE (${sql.join(
        columns.map((column) => sql.identifier(column)),
        sql`, `,
      )})
        ON TABLE public.${sql.identifier(table)} TO ${login}`);
    }
    await db.query(
      sql`GRANT USAGE ON SEQUENCE public.price_observations_id_seq TO ${login}`,
    );
  }
}
