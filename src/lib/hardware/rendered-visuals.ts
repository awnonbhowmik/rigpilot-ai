import { z } from "zod";
import manifest from "../../../data/hardware/rendered-visuals-v1.json";

export const renderedVisualIds = z
  .array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
  .max(30_000)
  .refine((ids) => new Set(ids).size === ids.length)
  .parse(manifest);

const renderedIds = new Set(renderedVisualIds);

export function renderedVisual({ id, name }: { id: string; name: string }) {
  if (!renderedIds.has(id)) return;
  const base = `/hardware-images/rendered-${id}`;
  return {
    path: `${base}.webp`,
    thumbnailPath: `${base}-thumb.webp`,
    alt: name,
    width: 540,
    height: 360,
    scope: "product-illustration" as const,
  };
}
