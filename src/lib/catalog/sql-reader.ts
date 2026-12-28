import { sql, type SQL } from "drizzle-orm";
import { catalogSearchSchema } from "@/schemas/catalog";
import { bundledBenchmarks } from "@/lib/performance/bundled";
import { publicBenchmarks } from "@/lib/performance/dataset";
import { componentSchema } from "@/schemas/domain";
import manifest from "../../../data/buildcores/manifest.json";
import { normalizeSearch, normalizeSocket, specFilters } from "./categories";
import type { CatalogProvider } from "./provider";

export interface CatalogSqlReader {
  query<Row extends Record<string, unknown>>(statement: SQL): Promise<Row[]>;
}

const dataset = sql`provider = ${manifest.provider} AND revision = ${manifest.revision}`;

export function createPostgresCatalog(
  reader: CatalogSqlReader,
): CatalogProvider {
  const browse: CatalogProvider["browse"] = async (raw, signal) => {
    signal?.throwIfAborted();
    const query = catalogSearchSchema.parse(raw);
    const scope = query.kind
      ? sql`${dataset} AND kind = ${query.kind}`
      : dataset;
    const conditions: SQL[] = [scope];
    const name = normalizeSearch(query.name);
    if (name) conditions.push(sql`strpos(search_text, ${name}) > 0`);
    if (query.manufacturer)
      conditions.push(
        sql`manufacturer_key = ${normalizeSearch(query.manufacturer)}`,
      );
    if (query.kind && query.spec) {
      const filter = specFilters[query.kind];
      const attribute = sql`specification -> ${filter.field}::text`;
      if (filter.type === "minimum") {
        conditions.push(
          sql`CASE WHEN jsonb_typeof(${attribute}) = 'number' THEN (${attribute})::numeric >= ${Number(query.spec)} ELSE false END`,
        );
      } else if (filter.type === "array") {
        conditions.push(
          sql`${attribute} @> ${JSON.stringify([normalizeSocket(query.spec)])}::jsonb`,
        );
      } else {
        conditions.push(
          sql`replace(upper(${attribute} #>> '{}'), ' ', '') = ${normalizeSocket(query.spec)}`,
        );
      }
    }
    const order = {
      name: sql`name_key COLLATE "C", id`,
      "name-desc": sql`name_key COLLATE "C" DESC, id`,
      manufacturer: sql`manufacturer_key COLLATE "C", name_key COLLATE "C", id`,
      recent: sql`"retrievedAt" DESC, name_key COLLATE "C", id`,
    }[query.sort];
    const offset = (query.page - 1) * query.pageSize;
    const [rows, manufacturers] = await Promise.all([
      reader.query<{
        specification: unknown;
      }>(sql`SELECT specification FROM catalog_components
        WHERE ${sql.join(conditions, sql` AND `)} ORDER BY ${order} LIMIT ${query.pageSize + 1} OFFSET ${offset}`),
      reader.query<{
        manufacturer: string;
      }>(sql`SELECT min(manufacturer) AS manufacturer FROM catalog_components
        WHERE ${scope} AND manufacturer_key <> '' GROUP BY manufacturer_key ORDER BY manufacturer_key COLLATE "C" LIMIT 50`),
    ]);
    return {
      items: rows
        .slice(0, query.pageSize)
        .map(({ specification }) => componentSchema.parse(specification)),
      manufacturers: manufacturers.map(({ manufacturer }) => manufacturer),
      page: query.page,
      hasNext: query.page < 100 && rows.length > query.pageSize,
    };
  };

  return {
    id: "postgres",
    browse,
    async search(query, signal) {
      return (await browse(catalogSearchSchema.parse(query), signal)).items;
    },
    async get(id, signal) {
      signal?.throwIfAborted();
      const rows = await reader.query<{ specification: unknown }>(
        sql`SELECT specification FROM catalog_components WHERE ${dataset} AND id = ${id} LIMIT 1`,
      );
      return rows[0] ? componentSchema.parse(rows[0].specification) : null;
    },
    async getBenchmarks(componentId, signal) {
      signal?.throwIfAborted();
      try {
        const rows = await reader.query<{ data: unknown }>(
          sql`SELECT data FROM benchmark_aggregate WHERE component_id=${componentId} ORDER BY dataset_id DESC, id LIMIT 40`,
        );
        if (rows.length)
          return publicBenchmarks.parse(rows.map(({ data }) => data));
      } catch {
        signal?.throwIfAborted();
      }
      return (await bundledBenchmarks()).filter(
        (record) => record.componentId === componentId,
      );
    },
  };
}
