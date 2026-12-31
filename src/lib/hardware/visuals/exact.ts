import { z } from "zod";
import { productImageSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import manifest from "../../../../data/hardware/visuals/exact-visuals-v1.json";

const licenses = {
  "CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC-BY-2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC-BY-3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC-BY-SA-2.0": "https://creativecommons.org/licenses/by-sa/2.0/",
  "CC-BY-SA-3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC-BY-SA-4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
} as const;
type OpenLicense = keyof typeof licenses;
const allowedLicenses = [
  ...(Object.keys(licenses) as OpenLicense[]),
  "Manufacturer permission",
] as const;

const exactVisualSchema = productImageSchema
  .extend({
    path: z.string().regex(/^\/hardware-images\/exact\/[a-z0-9-]+\.webp$/),
    thumbnailPath: productImageSchema.shape.thumbnailPath.unwrap(),
    origin: z.enum(["photograph", "manufacturer-render"]),
    license: z.enum(allowedLicenses),
    rightsUrl: productImageSchema.shape.source.optional(),
    sourceTitle: z.string().min(1).max(240),
    adaptation: z.string().min(1).max(150),
    reviewedAt: z.iso.date(),
  })
  .refine(
    ({ path, thumbnailPath }) =>
      thumbnailPath === path.replace(/\.webp$/, "-thumb.webp"),
  )
  .refine(
    ({ license, origin, rightsUrl }) =>
      license !== "Manufacturer permission" ||
      (origin === "manufacturer-render" && Boolean(rightsUrl)),
  );

export const exactVisuals = z
  .array(
    z.strictObject({
      id: z.string().regex(/^opendb-[0-9a-f-]{36}$/),
      productImage: exactVisualSchema,
    }),
  )
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length)
  .parse(manifest);

export type ExactImage = z.output<typeof exactVisualSchema>;

const byId = new Map(
  exactVisuals.map(({ id, productImage }) => [id, productImage]),
);

export function exactVisual(part?: Pick<Component, "id" | "source">) {
  return part?.source.mode === "external" ? byId.get(part.id) : undefined;
}

export function exactVisualCredit({
  credit,
  source,
  sourceTitle,
  license,
  rightsUrl,
  adaptation,
}: ExactImage) {
  return {
    credit,
    source,
    sourceTitle,
    license,
    licenseUrl:
      license === "Manufacturer permission" ? rightsUrl! : licenses[license],
    adaptation,
  };
}
