import { sql, type SQL } from "drizzle-orm";
import { componentSchema } from "@/schemas/domain";
import type { CatalogSqlReader } from "./sql-reader";
import { componentKinds, normalizeSocket } from "./categories";
import {
  candidateHints,
  candidateQuality,
  matchingCohortParts,
  shortlistCandidates,
  type CandidateHints,
} from "./candidate-selection";
import { bundledBenchmarks } from "@/features/performance/model/bundled";
import manifest from "../../../../data/catalog/manifest.json";

export { candidateHints } from "./candidate-selection";
const dataset = sql`provider=${manifest.provider} AND revision=${manifest.revision}`;
const field = (name: string) => sql`specification->>${name}`;
const number = (name: string) =>
  sql`CASE WHEN jsonb_typeof(specification->${name})='number' THEN (specification->>${name})::numeric END`;
export async function importedCandidates(
  reader: CatalogSqlReader,
  raw: CandidateHints,
) {
  const input = candidateHints.parse(raw);
  const scopedSocket = input.socket ? normalizeSocket(input.socket) : undefined;
  const cohortParts = [...matchingCohortParts(input)];
  const gpuText = sql`lower(coalesce(${field("gpuManufacturer")},'') || ' ' || coalesce(${field("graphicsProcessor")},'') || ' ' || name_key)`;
  const stratum = {
    cpu: sql`concat_ws('|',${field("socket")}, manufacturer_key)`,
    gpu: sql`concat_ws('|',${field("gpuManufacturer")},${field("graphicsProcessor")},${field("memoryGiB")})`,
    motherboard: sql`concat_ws('|',${field("socket")},${field("formFactor")},${field("memoryGeneration")})`,
    memory: sql`concat_ws('|',${field("generation")},${field("capacityGiB")})`,
    storage: sql`concat_ws('|',${field("interface")},CASE WHEN (${number("capacityGB")})>0 THEN floor(log(2,(${number("capacityGB")}))) END)`,
    psu: sql`concat_ws('|',${field("formFactor")},floor((${number("capacityWatts")})/150))`,
    case: sql`concat_ws('|',${field("formFactor")},manufacturer_key)`,
    cooling: sql`concat_ws('|',${field("liquidCooled")},${field("radiatorLengthMm")},manufacturer_key)`,
  };
  const benchmarkIds = (await bundledBenchmarks())
    .filter((record) => record.workload === input.workload)
    .map(({ componentId }) => componentId);
  const scopes = componentKinds.map((kind) => {
    const flags: SQL[] = [];
    const filters = [dataset, sql`kind=${kind}`];
    if (scopedSocket && (kind === "cpu" || kind === "motherboard"))
      filters.push(
        sql`(${field("socket")} IS NULL OR replace(upper(${field("socket")}),' ','')=${scopedSocket})`,
      );
    if (input.memory && (kind === "motherboard" || kind === "memory")) {
      const memory = field(
        kind === "motherboard" ? "memoryGeneration" : "generation",
      );
      filters.push(sql`(${memory} IS NULL OR ${memory}=${input.memory})`);
    }
    if (kind === "cpu" && input.cpuVendor)
      flags.push(
        sql`CASE WHEN manufacturer_key=${input.cpuVendor.toLowerCase()} THEN 20 ELSE 0 END`,
      );
    if (kind === "gpu") {
      if (input.cuda) {
        flags.push(
          sql`CASE WHEN ${field("cuda")}='true' OR ${gpuText} ~ '(nvidia|geforce|rtx|gtx)' THEN 30 ELSE 0 END`,
        );
        filters.push(sql`${field("cuda")} IS DISTINCT FROM 'false'`);
      }
      if (input.gpuVendor)
        flags.push(
          sql`CASE WHEN strpos(${gpuText},${input.gpuVendor.toLowerCase()}) > 0 THEN 15 ELSE 0 END`,
        );
      if (input.vram)
        filters.push(
          sql`((${number("memoryGiB")}) IS NULL OR (${number("memoryGiB")}) >= ${input.vram})`,
        );
      if (input.gpuLength)
        filters.push(
          sql`((${number("lengthMm")}) IS NULL OR (${number("lengthMm")}) <= ${input.gpuLength})`,
        );
      if (input.displays)
        flags.push(
          sql`CASE WHEN (${number("maxDisplays")}) >= ${input.displays} THEN 12 ELSE 0 END`,
        );
    }
    if (kind === "motherboard" && input.form)
      flags.push(
        sql`CASE WHEN ${field("formFactor")}=${input.form} THEN 16 ELSE 0 END`,
      );
    if (kind === "case" && input.form)
      flags.push(
        sql`CASE WHEN specification->'supportedMotherboardSizes' @> ${JSON.stringify([input.form])}::jsonb THEN 16 ELSE 0 END`,
      );
    if (kind === "memory" && input.ram)
      flags.push(
        sql`CASE WHEN (${number("capacityGiB")}) >= ${input.ram / 2} THEN 12 ELSE 0 END`,
      );
    if (kind === "storage" && input.storage)
      flags.push(
        sql`CASE WHEN (${number("capacityGB")}) >= ${input.storage} THEN 12 ELSE 0 END`,
      );
    if (benchmarkIds.length && (kind === "cpu" || kind === "gpu"))
      flags.push(
        sql`CASE WHEN id IN (${sql.join(
          benchmarkIds.map((id) => sql`${id}`),
          sql`,`,
        )}) THEN 12 ELSE 0 END`,
      );
    if (cohortParts.length)
      flags.push(
        sql`CASE WHEN id IN (${sql.join(
          cohortParts.map((id) => sql`${id}`),
          sql`,`,
        )}) THEN 10 ELSE 0 END`,
      );
    const score = sql.join(
      [
        ...flags,
        ...candidateQuality[kind].map(
          (field) => sql`CASE WHEN specification ? ${field} THEN 4 ELSE 0 END`,
        ),
      ],
      sql` + `,
    );
    return sql`(SELECT specification FROM (
      SELECT specification, id, score, row_number() OVER (PARTITION BY cohort ORDER BY score DESC, id) AS cohort_position
      FROM (SELECT specification, id, ${score} AS score, ${stratum[kind]} AS cohort FROM public.catalog_components
      WHERE ${sql.join(filters, sql` AND `)} ) scored
      ) ranked ORDER BY cohort_position, score DESC, id LIMIT 80)`;
  });
  const rows = await reader.query<{ specification: unknown }>(
    sql.join(scopes, sql` UNION ALL `),
  );
  return shortlistCandidates(
    rows.map(({ specification }) => componentSchema.parse(specification)),
    input,
    new Set(benchmarkIds),
  );
}
