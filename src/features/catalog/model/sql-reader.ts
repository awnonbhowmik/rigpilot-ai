import { sql, type SQL } from "drizzle-orm";
import { catalogSearchSchema } from "@/schemas/catalog";
import { bundledBenchmarks } from "@/features/performance/model/bundled";
import { publicBenchmarks } from "@/features/performance/model/dataset";
import { componentSchema } from "@/schemas/domain";
import manifest from "../../../../data/catalog/manifest.json";
import { normalizeSearch, normalizeSocket, specFilters } from "./categories";
import type { CatalogProvider } from "./provider";
import { capacityField, facetsFor, fold, queryTerms } from "./discovery";
import { catalogCohort } from "./cohorts";
import { curatedVariantKeys } from "./variant-index";

export interface CatalogSqlReader {
  query<Row extends Record<string, unknown>>(statement: SQL): Promise<Row[]>;
}

const dataset = sql`provider = ${manifest.provider} AND revision = ${manifest.revision}`;
const compact = (value: SQL) =>
  sql`regexp_replace(lower(coalesce(${value}, '')), '[^a-z0-9]', '', 'g')`;
const number = (key: string) =>
  sql`CASE WHEN jsonb_typeof(specification->${key})='number' THEN (specification->>${key})::numeric END`;
const platform = sql`CASE WHEN lower(concat_ws(' ', name_key, specification->>'model', specification->>'graphicsProcessor')) ~ '(^|[^a-z0-9])(laptop|mobile|notebook|max[- ]?q|(i[3579]-?[0-9]{4,5}|[3579][0-9]{3})(hx|hs|hk|h|u|p))([^a-z0-9]|$)' THEN 'mobile'
  WHEN kind='cpu' AND upper(specification->>'socket') ~ '^(AM[345]|LGA|STR|FM)' THEN 'desktop'
  WHEN kind='gpu' AND (specification ? 'lengthMm' OR specification ? 'slotsWide' OR
    (specification ? 'boardPowerWatts' AND specification->'powerConnectors' <> '[]'::jsonb)) THEN 'desktop' END`;
const partFamily = sql`CASE WHEN kind='cpu' THEN substring(lower(name_key) from '(ryzen +(?:threadripper|[3579])|core +(?:ultra +[3579]|i[3579])|athlon|pentium|celeron)')
  WHEN kind='gpu' THEN specification->>'graphicsProcessor' END`;
const searchDocument = sql`folded_search`;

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
    const name = fold(query.name);
    const terms = queryTerms(query.name);
    const textMatch = sql`strpos(${searchDocument}, ${name}) > 0`;
    const matched = terms.length
      ? sql`(${textMatch} OR (${sql.join(
          terms.map((term) => sql`strpos(${searchDocument},${term}) > 0`),
          sql` AND `,
        )}))`
      : textMatch;
    if (query.manufacturer)
      conditions.push(
        sql`manufacturer_key = ${normalizeSearch(query.manufacturer)}`,
      );
    for (const [key, value] of Object.entries(query.filters)) {
      const field = facetsFor(query.kind).find((item) => item.key === key);
      if (!field) continue;
      if (value.min !== undefined)
        conditions.push(sql`(${number(key)}) >= ${value.min}`);
      if (value.max !== undefined)
        conditions.push(sql`(${number(key)}) <= ${value.max}`);
      if (!value.values?.length) continue;
      const choices = value.values.map(fold);
      const attribute = sql`specification->>${key}`;
      if (key === "family" || key === "platform") {
        conditions.push(
          sql`${compact(key === "family" ? partFamily : platform)} IN (${sql.join(
            choices.map((choice) => sql`${choice}`),
            sql`,`,
          )})`,
        );
      } else if (field.type === "list") {
        conditions.push(
          sql`EXISTS (SELECT 1 FROM jsonb_array_elements_text(coalesce(specification->${key},'[]'::jsonb)) element WHERE ${compact(sql`element`)} IN (${sql.join(
            choices.map((choice) => sql`${choice}`),
            sql`,`,
          )}))`,
        );
      } else
        conditions.push(
          sql`${compact(attribute)} IN (${sql.join(
            choices.map((choice) => sql`${choice}`),
            sql`,`,
          )})`,
        );
    }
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
    const cohort =
      query.sort === "benchmark" &&
      (await catalogCohort(query.kind, query.cohort));
    const benchmarkOrder =
      cohort &&
      sql`CASE id ${sql.join(
        cohort.records.map(
          ({ componentId, score }) =>
            sql`WHEN ${componentId} THEN ${score}::numeric`,
        ),
        sql` `,
      )} END ${cohort.direction === "min" ? sql`ASC` : sql`DESC`} NULLS LAST, name_key, id`;
    const capacity = query.kind && capacityField[query.kind];
    const ranked = name
      ? sql`CASE
      WHEN ${compact(sql`name_key`)}=${name} OR ${compact(sql`specification->>'model'`)}=${name}
      OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(coalesce(specification->'modelNumbers','[]'::jsonb)) mpn WHERE ${compact(sql`mpn`)}=${name}) THEN 300
      WHEN starts_with(${compact(sql`name_key`)},${name}) OR starts_with(${compact(sql`specification->>'model'`)},${name})
      OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(coalesce(specification->'modelNumbers','[]'::jsonb)) mpn WHERE starts_with(${compact(sql`mpn`)},${name})) THEN 200
      WHEN ${compact(partFamily)} = ${name} THEN 180
      WHEN strpos(${searchDocument},${name}) > 0 THEN 150 ELSE 100 END DESC, name_key, id`
      : sql`name_key, id`;
    const order = {
      name: sql`name_key COLLATE "C", id`,
      "name-desc": sql`name_key COLLATE "C" DESC, id`,
      manufacturer: sql`manufacturer_key COLLATE "C", name_key COLLATE "C", id`,
      recent: sql`"retrievedAt" DESC, name_key COLLATE "C", id`,
      release: sql`(${number("releaseYear")}) DESC NULLS LAST, name_key, id`,
      capacity: capacity
        ? sql`(${number(capacity)}) DESC NULLS LAST, name_key, id`
        : sql`name_key, id`,
      benchmark: benchmarkOrder || sql`name_key, id`,
      relevance: ranked,
    }[query.sort];
    const offset = (query.page - 1) * query.pageSize;
    const filters = sql.join(conditions, sql` AND `);
    const pagination = sql`ORDER BY ${order} LIMIT ${query.pageSize + 1} OFFSET ${offset}`;
    const platformSearch = terms.some(
      (term) => term === "mobile" || term === "desktop",
    )
      ? platform
      : sql`NULL`;
    const matchingRows = name
      ? sql`WITH scoped AS MATERIALIZED (
      SELECT id, kind, name_key, manufacturer_key, "retrievedAt", specification,
        ${compact(sql`concat_ws(' ',search_text,specification->>'graphicsProcessor',${platformSearch})`)} AS folded_search
      FROM catalog_components WHERE ${filters}
    ) SELECT * FROM scoped WHERE ${matched}`
      : sql`SELECT id, kind, name_key, manufacturer_key, "retrievedAt", specification FROM catalog_components WHERE ${filters}`;
    const rowsQuery = query.grouped
      ? sql`WITH matching AS (${matchingRows}), ranked AS MATERIALIZED (
          SELECT id, coalesce(family.value, id) AS family_key,
            row_number() OVER (ORDER BY ${order}) AS position
          FROM matching LEFT JOIN jsonb_each_text(${JSON.stringify(curatedVariantKeys)}::jsonb) family ON family.key = matching.id
        ), page AS (
          SELECT family_key, min(position) AS first_position FROM ranked
          GROUP BY family_key ORDER BY first_position LIMIT ${query.pageSize + 1} OFFSET ${offset}
        )
        SELECT jsonb_agg(c.specification ORDER BY ranked.position) AS variants
        FROM page JOIN ranked USING (family_key)
        JOIN catalog_components c ON c.id = ranked.id AND ${dataset}
        GROUP BY page.family_key, page.first_position ORDER BY page.first_position`
      : sql`SELECT specification FROM (${matchingRows}) matching ${pagination}`;
    const [rows, manufacturers] = await Promise.all([
      reader.query<{
        specification?: unknown;
        variants?: unknown;
      }>(rowsQuery),
      reader.query<{
        manufacturer: string;
      }>(sql`SELECT min(manufacturer) AS manufacturer FROM catalog_components
        WHERE ${scope} AND manufacturer_key <> '' GROUP BY manufacturer_key ORDER BY manufacturer_key COLLATE "C" LIMIT 50`),
    ]);
    const groups = rows
      .slice(0, query.pageSize)
      .map((row) =>
        query.grouped
          ? componentSchema.array().nonempty().parse(row.variants)
          : [componentSchema.parse(row.specification)],
      );
    return {
      items: groups.map(([part]) => part),
      variants: query.grouped
        ? Object.fromEntries(
            groups.flatMap(([part, ...variants]) =>
              variants.length ? [[part.id, variants]] : [],
            ),
          )
        : undefined,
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
