import { sql } from "drizzle-orm";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";
import manifest from "../../../data/catalog/manifest.json";
import benchmark from "../../../data/benchmarks/blender-2026-12-28.json";
import journal from "../../../drizzle/meta/_journal.json";
import { requiredIndexes, tableGrants } from "./role-policy";

export const expectedMigration = journal.entries.at(-1)!.tag;
const tables = [
  ...new Set([
    ...Object.keys(tableGrants.runtime),
    ...Object.keys(tableGrants.catalog),
    "catalog_datasets",
    "catalog_import_runs",
    "benchmark_dataset",
    "benchmark_import",
  ]),
];

export async function readDatabaseReadiness(
  db: CatalogSqlReader,
  owner?: string,
) {
  const [structure] = await db.query<{
    missing_tables: string[];
    missing_indexes: string[];
  }>(sql`SELECT
    ARRAY(SELECT name FROM unnest(ARRAY[${sql.join(
      tables.map((table) => sql`${table}::text`),
      sql`,`,
    )}]) name WHERE to_regclass('public.' || name) IS NULL) AS missing_tables,
    ARRAY(SELECT name FROM unnest(ARRAY[${sql.join(
      requiredIndexes.map((index) => sql`${index}::text`),
      sql`,`,
    )}]) name WHERE
      NOT EXISTS (SELECT 1 FROM pg_index WHERE indexrelid=to_regclass('public.' || name) AND indisvalid)) AS missing_indexes`);
  const schema =
    !structure.missing_tables.length && !structure.missing_indexes.length;
  const has = (...names: string[]) =>
    names.every((name) => !structure.missing_tables.includes(name));
  const [catalog, publicBenchmarks, tracking, quota, authorization] =
    await Promise.all([
      has("catalog_components")
        ? db.query<{
            count: number;
          }>(sql`SELECT count(*)::int AS count FROM catalog_components
      WHERE provider=${manifest.provider} AND revision=${manifest.revision}`)
        : [],
      owner || !has("benchmark_dataset", "benchmark_aggregate")
        ? []
        : db.query<{ count: number }>(
            sql`SELECT count(*)::int AS count FROM benchmark_aggregate WHERE dataset_id=${benchmark.id}`,
          ),
      owner &&
      has("saved_builds", "owner_inventory", "owner_purchase", "owner_watch")
        ? db.query<{ count: number }>(
            sql`SELECT count(*)::int AS count FROM saved_builds WHERE owner_id=${owner}`,
          )
        : [],
      has(
        "retailer_control",
        "retailer_usage_window",
        "retailer_reservation",
        "retailer_search_cache",
      )
        ? db.query<{ enabled: boolean }>(
            sql`SELECT enabled FROM retailer_control WHERE provider='serpapi'`,
          )
        : [],
      has("authorized_owner")
        ? db.query<{ configured: boolean }>(sql`SELECT EXISTS
      (SELECT 1 FROM authorized_owner WHERE enabled ${owner ? sql`AND github_id=${owner}` : sql``}) AS configured`)
        : [],
    ]);
  return {
    expectedMigration,
    schema,
    missingTables: structure.missing_tables,
    missingIndexes: structure.missing_indexes,
    ownerConfigured: authorization[0]?.configured ?? false,
    catalog: {
      revision: manifest.revision,
      records: catalog[0]?.count ?? null,
    },
    benchmark: {
      revision: benchmark.id,
      databaseRecords: publicBenchmarks[0]?.count ?? null,
    },
    tracking: tracking[0] ? { savedBuilds: tracking[0].count } : null,
    quota: {
      available: Boolean(quota[0]),
      enabled: quota[0]?.enabled ?? false,
    },
  };
}
