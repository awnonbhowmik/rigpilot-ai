import { sql } from "drizzle-orm";
import type { z } from "zod";
import type { Benchmark } from "@/types/domain";
import type { blenderManifest } from "@/features/performance/model/dataset";
import { openAdminDatabase } from "../database/catalog";

export async function persistPilot(
  manifest: z.output<typeof blenderManifest>,
  records: Benchmark[],
  report: object,
  local?: string,
) {
  const connection = await openAdminDatabase(Boolean(local), local);
  try {
    await connection.db.transaction(async (database) => {
      await database.query(sql`SELECT pg_advisory_xact_lock(742301, 912)`);
      await database.query(sql`INSERT INTO benchmark_dataset (id, license, manifest) VALUES (${manifest.id}, ${manifest.license}, ${JSON.stringify(manifest)}::jsonb)
        ON CONFLICT (id) DO NOTHING`);
      for (const record of records) {
        const evidence = record.evidence!;
        await database.query(sql`INSERT INTO benchmark_aggregate (id, dataset_id, component_id, identity_key, suite, suite_version, test, data)
          VALUES (${evidence.id}, ${manifest.id}, ${record.componentId}, ${evidence.identity.key}, ${record.suite}, ${record.version}, ${evidence.protocol.test}, ${JSON.stringify(record)}::jsonb)
          ON CONFLICT (id) DO NOTHING`);
      }
      await database.query(
        sql`INSERT INTO benchmark_import (dataset_id, report) VALUES (${manifest.id}, ${JSON.stringify(report)}::jsonb)`,
      );
    });
    return connection.db
      .query(sql`SELECT relname, pg_total_relation_size(oid)::int AS bytes
      FROM pg_class WHERE relname IN ('benchmark_dataset','benchmark_aggregate','benchmark_import') AND relnamespace = 'public'::regnamespace ORDER BY relname`);
  } finally {
    await connection.close();
  }
}
