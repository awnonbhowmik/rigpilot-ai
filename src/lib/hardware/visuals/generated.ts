import { z } from "zod";
import { productImageSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import manifest from "../../../../data/hardware/visuals/generated-visuals-v1.json";

const generatedVisualSchema = productImageSchema
  .omit({ license: true, credit: true })
  .extend({
    id: z.string().regex(/^opendb-[0-9a-f-]{36}$/),
    path: z.string().regex(/^\/hardware-images\/ai\/[a-z0-9-]+\.webp$/),
    thumbnailPath: productImageSchema.shape.thumbnailPath.unwrap(),
    generator: z.string().min(1).max(120),
    reviewedAt: z.iso.date(),
    prompt: z.string().min(1).max(4000),
  })
  .refine(
    ({ path, thumbnailPath }) =>
      thumbnailPath === path.replace(/\.webp$/, "-thumb.webp"),
  );

export const generatedVisuals = z
  .array(generatedVisualSchema)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length)
  .refine((rows) => new Set(rows.map(({ path }) => path)).size === rows.length)
  .parse(manifest);

const visualsById = new Map(generatedVisuals.map((row) => [row.id, row]));

export function generatedVisual(part?: Pick<Component, "id" | "source">) {
  if (part?.source.mode === "external") return visualsById.get(part.id);
}
