import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import { type SQL } from "drizzle-orm";
import postgres from "postgres";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";
import { serverEnvironment } from "@/lib/security/environment";
import type { PrivateStore } from "@/lib/retailers/quota";
import * as schema from "./schema";

function openPrivateDatabase(url: string) {
  const client = postgres(url, {
    max: 2,
    prepare: false,
    connect_timeout: 5,
    idle_timeout: 10,
    max_lifetime: 60,
    onnotice: () => {},
  });
  return drizzle(client, { schema });
}

let database: ReturnType<typeof openPrivateDatabase> | undefined;
export function privateDatabase() {
  const url = serverEnvironment().PRIVATE_DATABASE_URL;
  if (!url) throw new Error("Private workspace is unavailable");
  return (database ??= openPrivateDatabase(url));
}

export function privateStore(): PrivateStore {
  const db = privateDatabase();
  const wrap = (connection: Pick<typeof db, "execute">): CatalogSqlReader => ({
    async query<Row extends Record<string, unknown>>(statement: SQL) {
      return [...(await connection.execute<Row>(statement))] as Row[];
    },
  });
  return {
    ...wrap(db),
    transaction: (run) => db.transaction((tx) => run(wrap(tx))),
  };
}
