import "server-only";

import { createDatabase } from "@/lib/database/client";
import { serverEnvironment } from "@/lib/security/environment";
import { demoCatalog } from "./demo-provider";
import { createPostgresCatalog } from "./sql-reader";
import { guardCatalog } from "./service";
import type { CatalogView } from "@/schemas/catalog";
import type { CatalogProvider } from "./provider";
import { curatedCatalog } from "./curated";

const postgres = guardCatalog(
  createPostgresCatalog({
    async query<Row extends Record<string, unknown>>(
      statement: Parameters<ReturnType<typeof createDatabase>["execute"]>[0],
    ) {
      const result = await createDatabase(
        AbortSignal.timeout(4500),
      ).execute<Row>(statement);
      return result.rows;
    },
  }),
);
const unified: CatalogProvider = {
  id: "postgres",
  browse: (query, signal) =>
    postgres.browse(query, signal).catch(async () => ({
      ...(await curatedCatalog.browse(query, signal)),
      fallback: true,
    })),
  search: (query, signal) =>
    postgres
      .search(query, signal)
      .catch(() => curatedCatalog.search(query, signal)),
  async get(id, signal) {
    return (
      (await postgres.get(id, signal).catch(() => null)) ??
      curatedCatalog.get(id, signal)
    );
  },
  getBenchmarks: (id, signal) =>
    postgres
      .getBenchmarks(id, signal)
      .catch(() => curatedCatalog.getBenchmarks(id, signal)),
};

export function catalogFor(view: CatalogView) {
  if (view === "demo") return demoCatalog;
  let backend: ReturnType<typeof serverEnvironment>["CATALOG_BACKEND"] =
    "sample";
  try {
    backend = serverEnvironment().CATALOG_BACKEND;
  } catch {
    // A bad private setting must leave the bundled catalog usable.
  }
  return backend === "postgres" ? unified : curatedCatalog;
}
