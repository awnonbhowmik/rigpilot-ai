import { sql } from "drizzle-orm";
import { z } from "zod";
import { componentSchema } from "@/schemas/domain";
import type { CatalogSqlReader } from "./sql-reader";
import { componentKinds, normalizeSocket } from "./categories";
import manifest from "../../../data/buildcores/manifest.json";

export const candidateHints = z.strictObject({
  socket: z.string().trim().min(1).max(40).optional(),
  cuda: z.boolean().default(false),
});

export async function importedCandidates(
  reader: CatalogSqlReader,
  raw: z.input<typeof candidateHints>,
) {
  const input = candidateHints.parse(raw);
  const socket = input.socket ? normalizeSocket(input.socket) : undefined;
  const scopes = componentKinds.map((kind) => {
    const platform =
      socket && (kind === "cpu" || kind === "motherboard")
        ? sql`AND (specification->>'socket' IS NULL OR replace(upper(specification->>'socket'), ' ', '')=${socket})`
        : sql``;
    const priority =
      kind === "gpu" && input.cuda
        ? sql`(upper(coalesce(specification->>'chipset','')) LIKE 'NVIDIA%' OR upper(specification->>'name') LIKE '%GEFORCE%') DESC,`
        : sql``;
    return sql`(SELECT specification, kind, name_key, id FROM public.catalog_components
      WHERE provider=${manifest.provider} AND revision=${manifest.revision} AND kind=${kind} ${platform}
      ORDER BY ${priority} name_key, id LIMIT 12)`;
  });
  const rows = await reader.query<{ specification: unknown }>(
    sql`SELECT specification FROM (${sql.join(scopes, sql` UNION ALL `)}) parts ORDER BY kind, name_key, id`,
  );
  return componentSchema
    .array()
    .max(96)
    .parse(rows.map(({ specification }) => specification));
}
