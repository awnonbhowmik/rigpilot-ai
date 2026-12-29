import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { sql } from "drizzle-orm";
import { normalizeSearch } from "@/features/catalog/model/categories";
import type { CatalogSqlReader } from "@/features/catalog/model/sql-reader";
import { componentSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import manifest from "../../data/catalog/manifest.json";
import {
  processCatalog,
  type ImportOutcome,
  type ImportTarget,
} from "./pipeline";

export interface CatalogAdmin extends CatalogSqlReader {
  transaction<T>(run: (reader: CatalogSqlReader) => Promise<T>): Promise<T>;
}

function target(reader: CatalogSqlReader, runId: string): ImportTarget {
  return {
    async write(parts: Component[]) {
      const outcome: ImportOutcome = { imported: 0, unchanged: 0, updated: 0 };
      const ids = sql.join(
        parts.map(({ id }) => sql`${id}`),
        sql`, `,
      );
      const existing = await reader.query<{
        id: string;
        specification: unknown;
      }>(
        sql`SELECT id, specification FROM catalog_components WHERE id IN (${ids})`,
      );
      const byId = new Map(
        existing.map(({ id, specification }) => [id, specification]),
      );
      const values = parts.flatMap((part) => {
        const json = JSON.parse(JSON.stringify(part)) as unknown;
        const old = byId.get(part.id);
        if (old !== undefined && isDeepStrictEqual(old, json)) {
          outcome.unchanged += 1;
          return [];
        }
        if (old === undefined) outcome.imported += 1;
        else {
          const previous = componentSchema.parse(old);
          if (
            previous.source.provider !== part.source.provider ||
            previous.source.reference !== part.source.reference
          )
            throw new Error("Component identity conflict");
          outcome.updated += 1;
        }
        const searchText = normalizeSearch(
          [
            part.name,
            part.manufacturer,
            part.model,
            ...(part.modelNumbers ?? []),
          ]
            .filter(Boolean)
            .join(" "),
        );
        return [
          sql`(${part.id}, ${part.kind}, ${JSON.stringify(json)}::jsonb, ${part.source.retrievedAt}::timestamptz,
          ${part.source.provider}, ${part.source.revision}, ${part.source.reference}, ${normalizeSearch(part.name)},
          ${part.manufacturer ?? null}, ${normalizeSearch(part.manufacturer ?? "")}, ${searchText}, now())`,
        ];
      });
      if (values.length)
        await reader.query(sql`
        INSERT INTO catalog_components (id,kind,specification,"retrievedAt",provider,revision,source_ref,name_key,manufacturer,manufacturer_key,search_text,imported_at)
        VALUES ${sql.join(values, sql`, `)}
        ON CONFLICT (id) DO UPDATE SET kind=excluded.kind, specification=excluded.specification, "retrievedAt"=excluded."retrievedAt",
          revision=excluded.revision, name_key=excluded.name_key, manufacturer=excluded.manufacturer,
          manufacturer_key=excluded.manufacturer_key, search_text=excluded.search_text, imported_at=excluded.imported_at
      `);
      return outcome;
    },
    async issues(issues) {
      const tuples = issues.map(
        ({ position, category, kind, path, reason }) => sql`
        (${runId}::uuid,${position},${category},${path},${kind},${reason})
      `,
      );
      await reader.query(sql`INSERT INTO catalog_import_issues (run_id,position,category,source_path,kind,reason)
        VALUES ${sql.join(tuples, sql`, `)}`);
    },
  };
}

export async function importCatalog(
  database: CatalogAdmin,
  read: (path: string) => Promise<string>,
  paths = manifest.paths,
) {
  const runId = randomUUID();
  await database.query(sql`INSERT INTO catalog_datasets(provider,revision,repository,license,retrieved_at)
    VALUES (${manifest.provider},${manifest.revision},${manifest.repository},${manifest.license},${manifest.retrievedAt}::timestamptz)
    ON CONFLICT DO NOTHING`);
  await database.query(sql`INSERT INTO catalog_import_runs(id,provider,revision)
    VALUES (${runId}::uuid,${manifest.provider},${manifest.revision})`);
  try {
    const summary = await database.transaction(async (transaction) => {
      await transaction.query(sql`SELECT pg_advisory_xact_lock(94124, 37202)`);
      const report = await processCatalog(
        paths,
        read,
        target(transaction, runId),
      );
      await transaction.query(sql`UPDATE catalog_import_runs
        SET status='complete', finished_at=now(), summary=${JSON.stringify(report)}::jsonb WHERE id=${runId}::uuid`);
      return report;
    });
    return { runId, ...summary };
  } catch (error) {
    await database.query(
      sql`UPDATE catalog_import_runs SET status='failed', finished_at=now() WHERE id=${runId}::uuid`,
    );
    throw error;
  }
}

export async function catalogStats(reader: CatalogSqlReader) {
  const counts = await reader.query(sql`SELECT kind, count(*)::integer AS count
    FROM catalog_components WHERE provider=${manifest.provider} AND revision=${manifest.revision} GROUP BY kind ORDER BY kind`);
  const storage =
    await reader.query(sql`SELECT relname AS relation, pg_total_relation_size(oid)::integer AS bytes, pg_table_size(oid)::integer AS table_bytes, pg_indexes_size(oid)::integer AS index_bytes
    FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ('catalog_components','catalog_datasets','catalog_import_runs','catalog_import_issues')
    ORDER BY relname`);
  return { counts, storage };
}
