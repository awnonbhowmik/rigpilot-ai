import { posix } from "node:path";
import legacyImageModels from "../../../../data/hardware/visuals/legacy-image-models.json";
import { exactVisuals } from "./exact";
import { generatedVisuals } from "./generated";
import { renderedVisualIds, renderedVisualPaths } from "./rendered";

const hardwareAliases = new Map<string, string>();
const catalogAliases = new Map<string, string>();
const exactById = new Map(
  exactVisuals.map(({ id, productImage }) => [id, productImage]),
);

for (const { path, thumbnailPath } of exactById.values()) {
  hardwareAliases.set(posix.basename(path), path);
  hardwareAliases.set(posix.basename(thumbnailPath), thumbnailPath);
}
for (const { path, thumbnailPath } of generatedVisuals) {
  hardwareAliases.set(`ai-${posix.basename(path)}`, path);
  hardwareAliases.set(`ai-${posix.basename(thumbnailPath)}`, thumbnailPath);
}
for (const id of renderedVisualIds) {
  const image = renderedVisualPaths(id)!;
  hardwareAliases.set(`rendered-${id}.webp`, image.path);
  hardwareAliases.set(`rendered-${id}-thumb.webp`, image.thumbnailPath);
}
for (const [name, id] of Object.entries(legacyImageModels)) {
  const rendered = renderedVisualPaths(id);
  const image = exactById.get(id) ?? rendered;
  if (!image) continue;

  catalogAliases.set(`${name}.webp`, image.path);
  catalogAliases.set(`${name}-thumb.webp`, image.thumbnailPath);
  hardwareAliases.set(`${name}.webp`, image.path);
  hardwareAliases.set(`${name}-thumb.webp`, image.thumbnailPath);
  if (!rendered) {
    hardwareAliases.set(`rendered-${id}.webp`, image.path);
    hardwareAliases.set(`rendered-${id}-thumb.webp`, image.thumbnailPath);
  }
}

export async function redirectLegacyImage(
  params: Promise<{ file: string }>,
  source: "catalog" | "hardware",
) {
  const { file } = await params;
  const aliases = source === "catalog" ? catalogAliases : hardwareAliases;
  const location = aliases.get(file);
  return location
    ? new Response(null, { status: 307, headers: { location } })
    : new Response(null, { status: 404 });
}
