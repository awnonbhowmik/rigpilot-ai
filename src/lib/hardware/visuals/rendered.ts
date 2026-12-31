import { z } from "zod";
import manifest from "../../../../data/hardware/visuals/rendered-visuals-v1.json";

const groups = z
  .record(
    z.string().regex(/^[a-z]+(?:-[a-z]+)*$/),
    z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)),
  )
  .parse(manifest);
const entries = Object.entries(groups).flatMap(([kind, ids]) =>
  ids.map((id) => [id, kind] as const),
);
const renderedKinds = new Map(entries);
if (entries.length > 30_000 || renderedKinds.size !== entries.length)
  throw new Error("Invalid rendered hardware image catalog");

export const renderedVisualIds = [...renderedKinds.keys()];

export function renderedVisualPaths(id: string) {
  const kind = renderedKinds.get(id);
  if (!kind) return;
  const base = `/hardware-images/renders/${kind}/${id}`;
  return { path: `${base}.webp`, thumbnailPath: `${base}-thumb.webp` };
}

export function renderedVisual({ id, name }: { id: string; name: string }) {
  const paths = renderedVisualPaths(id);
  if (!paths) return;
  return {
    ...paths,
    alt: name,
    width: 540,
    height: 360,
    scope: "product-illustration" as const,
  };
}
