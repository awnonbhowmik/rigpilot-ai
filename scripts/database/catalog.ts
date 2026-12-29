import { mkdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import { drizzle as pgliteDrizzle } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as postgresDrizzle } from "drizzle-orm/postgres-js";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import postgres, { type ISql } from "postgres";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";
import { validateEnvironment } from "@/lib/validation/environment";
import type { CatalogAdmin } from "../catalog/store";

const dialect = new PgDialect();
const migrationsFolder = "drizzle";

export function localReader(db: Pick<PGlite, "query">): CatalogSqlReader {
  return {
    async query<Row extends Record<string, unknown>>(
      statement: Parameters<CatalogSqlReader["query"]>[0],
    ) {
      const query = dialect.sqlToQuery(statement);
      return (await db.query<Row>(query.sql, query.params)).rows;
    },
  };
}

export function localAdmin(db: PGlite): CatalogAdmin {
  return {
    ...localReader(db),
    transaction: (task) =>
      db.transaction((transaction) => task(localReader(transaction))),
  };
}

function postgresReader(db: ISql): CatalogSqlReader {
  return {
    async query<Row extends Record<string, unknown>>(
      statement: Parameters<CatalogSqlReader["query"]>[0],
    ) {
      const query = dialect.sqlToQuery(statement);
      return [...(await db.unsafe<Row[]>(query.sql, query.params as never[]))];
    },
  };
}

export async function openAdminDatabase(
  local: boolean,
  directory = ".rigpilot/catalog-pg",
) {
  if (local) {
    await mkdir(directory, { recursive: true });
    const db = await PGlite.create(directory);
    return {
      db: localAdmin(db),
      migrate: () => migratePglite(pgliteDrizzle(db), { migrationsFolder }),
      close: () => db.close(),
    };
  }
  const url = validateEnvironment(process.env).DATABASE_ADMIN_URL;
  if (!url) throw new Error("Set DATABASE_ADMIN_URL or pass --local");
  const client = postgres(url, {
    max: 1,
    connect_timeout: 8,
    idle_timeout: 10,
    onnotice: () => {},
  });
  const db: CatalogAdmin = {
    ...postgresReader(client),
    async transaction(task) {
      return (await client.begin((transaction) =>
        task(postgresReader(transaction)),
      )) as Awaited<ReturnType<typeof task>>;
    },
  };
  return {
    db,
    migrate: () =>
      migratePostgres(postgresDrizzle(client), { migrationsFolder }),
    close: () => client.end({ timeout: 3 }),
  };
}
