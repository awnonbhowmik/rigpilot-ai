import { parseArgs } from "node:util";
import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { openAdminDatabase } from "../catalog/database";
import {
  applyRolePolicy,
  roleCapabilities,
  roleNames,
  type RoleKind,
} from "@/lib/database/role-policy";
import { readDatabaseReadiness } from "@/lib/database/readiness";
import { loadEnvConfig } from "@next/env";

async function run() {
  const { values } = parseArgs({
    options: {
      local: { type: "string" },
      "apply-grants": { type: "boolean" },
    },
  });
  if (!values.local) loadEnvConfig(process.cwd());
  const connection = await openAdminDatabase(
    Boolean(values.local),
    values.local,
  );
  try {
    const report = await connection.db.transaction(async (db) => {
      const roles = [];
      for (const [key, login] of Object.entries(roleNames)) {
        const kind = key as RoleKind;
        const [state] = await db.query<{ safe: boolean }>(sql`SELECT
          rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
            AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) AS safe
          FROM pg_roles WHERE rolname=${login}`);
        if (values["apply-grants"]) {
          if (!state?.safe)
            throw new Error(
              "Create a direct restricted login for each runtime role before applying grants.",
            );
          await applyRolePolicy(db, kind);
        }
        if (!state?.safe) {
          roles.push({ kind, safeLogin: false as const });
          continue;
        }
        const grants = await roleCapabilities(db, kind, login);
        const [isolation] = await db.query<{
          owner_config_write: boolean;
          catalog_write: boolean;
          private_read: boolean;
          migrations_access: boolean;
          import_write: boolean;
          owns_objects: boolean;
        }>(sql`SELECT
          has_any_column_privilege(${login}, 'public.authorized_owner', 'INSERT, UPDATE') OR has_table_privilege(${login}, 'public.authorized_owner', 'DELETE, TRUNCATE') AS owner_config_write,
          has_any_column_privilege(${login}, 'public.catalog_components', 'INSERT, UPDATE') OR has_table_privilege(${login}, 'public.catalog_components', 'DELETE, TRUNCATE') AS catalog_write,
          has_any_column_privilege(${login}, 'public.owner_system', 'SELECT') OR has_any_column_privilege(${login}, 'public.auth_session', 'SELECT') OR has_any_column_privilege(${login}, 'public.saved_builds', 'SELECT') AS private_read,
          has_schema_privilege(${login}, 'drizzle', 'USAGE, CREATE') AS migrations_access,
          has_any_column_privilege(${login}, 'public.benchmark_aggregate', 'INSERT, UPDATE') OR has_table_privilege(${login}, 'public.benchmark_aggregate', 'DELETE, TRUNCATE') AS import_write,
          EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname IN ('public', 'drizzle') AND c.relowner=(SELECT oid FROM pg_roles WHERE rolname=${login})) AS owns_objects`);
        const safe =
          !isolation.owner_config_write &&
          !isolation.catalog_write &&
          !isolation.migrations_access &&
          !isolation.import_write &&
          !isolation.owns_objects &&
          (kind === "runtime" || !isolation.private_read);
        roles.push({
          kind,
          safeLogin: true as const,
          ...grants,
          ...isolation,
          safe,
        });
      }
      return roles;
    });
    const expected = readMigrationFiles({ migrationsFolder: "drizzle" });
    const migration = await connection.db.query<{
      hash: string;
      created_at: string;
    }>(
      sql`SELECT hash, created_at::text FROM drizzle.__drizzle_migrations ORDER BY created_at, id`,
    );
    const journalMatches =
      expected.length === migration.length &&
      expected.every(
        ({ hash, folderMillis }, i) =>
          hash === migration[i].hash &&
          String(folderMillis) === migration[i].created_at,
      );
    const ready = await readDatabaseReadiness(connection.db);
    console.log(
      JSON.stringify(
        {
          migrationEntries: migration.length,
          journalMatches,
          database: ready,
          roles: report,
        },
        null,
        2,
      ),
    );
    if (
      !ready.schema ||
      !journalMatches ||
      report.some(
        (role) =>
          !role.safeLogin ||
          !role.safe ||
          !role.schema_usage ||
          role.can_create ||
          role.missing?.length ||
          !role.column_update ||
          (role.kind === "runtime" && !role.sequence_usage),
      )
    )
      process.exitCode = 1;
  } finally {
    await connection.close();
  }
}

run().catch(() => {
  console.error(
    "Database audit failed. Check the administrative connection, migration journal and dedicated runtime roles.",
  );
  process.exitCode = 1;
});
