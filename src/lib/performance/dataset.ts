import { z } from "zod";
import { benchmarkSchema } from "@/schemas/domain";

export const blenderManifest = z.strictObject({
  id: z.string().regex(/^blender-open-data-\d{4}-\d{2}-\d{2}$/),
  source: z.literal("Blender Open Data"),
  page: z.literal("https://opendata.blender.org/download"),
  download: z.literal(
    "https://opendata.blender.org/snapshots/opendata-latest.zip",
  ),
  license: z.literal("CC0-1.0"),
  sha256: z.hash("sha256"),
  archiveBytes: z.int().positive().max(150_000_000),
  member: z.string().regex(/^opendata-\d{4}-\d{2}-\d{2}-\d{6}\+0000\.jsonl$/),
  retrievedAt: z.iso.datetime({ offset: true }),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  scriptVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  scriptHash: z.hash("sha256"),
  scene: z.enum(["monster", "junkshop", "classroom"]),
  sceneHash: z.hash("sha256"),
  seconds: z.int().min(1).max(300),
  minimumSamples: z.int().min(3).max(100),
  systems: z
    .array(
      z.object({
        distribution: z.string().min(1).max(50),
        version: z.string().min(1).max(30),
      }),
    )
    .min(1)
    .max(5),
});
export const publicBenchmarks = z
  .array(benchmarkSchema)
  .max(600)
  .refine((rows) =>
    rows.every(
      (row) =>
        row.source.mode === "external" &&
        row.source.license === "CC0-1.0" &&
        row.evidence?.classification === "community" &&
        row.evidence.distribution.count >= 3,
    ),
  );
