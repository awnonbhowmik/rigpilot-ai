import "server-only";

import { createDatabase } from "@/lib/database/client";
import { serverEnvironment } from "@/lib/security/environment";
import snapshot from "../../../public/catalog-data/sample.json";
import { optimizerCatalog } from "./optimizer-pool";
import { demoCatalog } from "./demo-provider";
import { createMemoryCatalog } from "./memory-provider";
import { createPostgresCatalog } from "./sql-reader";
import { guardCatalog, selectCatalog } from "./service";
import type { CatalogView } from "@/schemas/catalog";

const sample = createMemoryCatalog("sample", snapshot);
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

export function catalogFor(view: CatalogView) {
  if (view === "optimizer") return optimizerCatalog;
  let backend: ReturnType<typeof serverEnvironment>["CATALOG_BACKEND"] =
    "sample";
  try {
    backend = serverEnvironment().CATALOG_BACKEND;
  } catch {
    // A bad private setting must leave the bundled catalog usable.
  }
  return selectCatalog(view, backend, {
    sample,
    demo: demoCatalog,
    postgres: () => postgres,
  });
}
