import { z } from "zod";
import { productImageSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import manifest from "../../../data/hardware/images-v1.json";

export const reviewedImages = z
  .array(
    z.strictObject({
      id: z.string().regex(/^opendb-[0-9a-f-]{36}$/),
      productImage: productImageSchema,
    }),
  )
  .max(200)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length)
  .parse(manifest);
const images = new Map(
  reviewedImages.map(({ id, productImage }) => [id, productImage]),
);
export function productImage(
  part?: Pick<Component, "id" | "source" | "productImage">,
) {
  return part?.source.mode === "external"
    ? (images.get(part.id) ?? part.productImage)
    : undefined;
}
