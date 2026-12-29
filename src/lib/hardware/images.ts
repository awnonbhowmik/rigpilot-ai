import { z } from "zod";
import { productImageSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import manifest from "../../../data/hardware/images-v1.json";

const approvedLicenses = {
  "CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC-BY-2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC-BY-3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC-BY-SA-4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
} as const;
export const photoLicenseUrl = (license: string) =>
  approvedLicenses[license as keyof typeof approvedLicenses];

export const reviewedImages = z
  .array(
    z.strictObject({
      id: z.string().regex(/^opendb-[0-9a-f-]{36}$/),
      productImage: productImageSchema
        .extend({
          thumbnailPath: productImageSchema.shape.thumbnailPath.unwrap(),
          license: z.enum(
            Object.keys(approvedLicenses) as (keyof typeof approvedLicenses)[],
          ),
          adaptation: z.string().min(1).max(120).optional(),
        })
        .refine(
          ({ path, thumbnailPath }) =>
            thumbnailPath === path.replace(/\.[a-z]+$/, "-thumb.webp"),
        ),
    }),
  )
  .max(30_000)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length)
  .refine(
    (rows) =>
      new Set(rows.map(({ productImage }) => productImage.path)).size ===
      rows.length,
  )
  .parse(manifest);
const images = new Map(
  reviewedImages.map(({ id, productImage }) => [id, productImage]),
);
export function productImage(part?: Pick<Component, "id" | "source">) {
  return part?.source.mode === "external" ? images.get(part.id) : undefined;
}

export function resolveHardwareVisual(
  category: Component["kind"],
  part?: Pick<Component, "id" | "source">,
) {
  const asset = productImage(part);
  return asset
    ? { type: "photo" as const, category, asset }
    : { type: "illustration" as const, category };
}
