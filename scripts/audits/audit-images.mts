import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { curatedParts } from "@/features/catalog/model/curated";
import { groupVariants } from "@/features/catalog/model/variants";
import { accessoryCatalog } from "@/lib/hardware/accessories";
import { exactVisuals } from "@/lib/hardware/visuals/exact";
import { generatedVisuals } from "@/lib/hardware/visuals/generated";
import { renderedVisualIds } from "@/lib/hardware/visuals/rendered";
import {
  displayHardwareVisual,
  resolveAccessoryVisual,
  resolveHardwareVisual,
  type HardwareVisual,
} from "@/lib/hardware/visuals";

const { values } = parseArgs({ options: { missing: { type: "boolean" } } });
const root = "public/hardware-images";
const figureSources = new Set<string>();
const figures = new Set(
  readdirSync(`${root}/figures`)
    .filter((name) => name.endsWith(".svg"))
    .map((name) => {
      const file = readFileSync(`${root}/figures/${name}`, "utf8");
      if (
        !file.includes('viewBox="0 0 240 132"') ||
        /<script|<foreignObject|https?:[^/]/i.test(file)
      )
        throw new Error(`Invalid fallback illustration ${name}`);
      if (figureSources.has(file))
        throw new Error(`Duplicate fallback illustration: ${name}`);
      figureSources.add(file);
      return `/hardware-images/figures/${name}`;
    }),
);

const entries = [
  ...curatedParts.map((part) => ({
    id: part.id,
    name: part.name,
    kind: part.kind,
    visual: resolveHardwareVisual(part.kind, part),
  })),
  ...accessoryCatalog.map((part) => ({
    id: part.id,
    name: part.name,
    kind: part.kind,
    visual: resolveAccessoryVisual(part),
  })),
];

const known = new Set(entries.map(({ id }) => id));
const manifested = new Set([
  ...exactVisuals.map(({ id }) => id),
  ...renderedVisualIds,
  ...generatedVisuals.map(({ id }) => id),
]);
for (const id of manifested) {
  if (!known.has(id)) throw new Error(`Unknown hardware ID: ${id}`);
}

const paths = new Set<string>();
const content = new Map<string, string>();

async function checkAsset(path: string) {
  if (paths.has(path)) throw new Error(`Shared image path: ${path}`);
  paths.add(path);
  const bytes = readFileSync("public" + path);
  const digest = createHash("sha256").update(bytes).digest("hex");
  const duplicate = content.get(digest);
  if (duplicate)
    throw new Error(`Duplicate image content: ${path} and ${duplicate}`);
  content.set(digest, path);
  return sharp(bytes).metadata();
}

async function check(visual: HardwareVisual, kind: string) {
  if (!figures.has(visual.figure.path))
    throw new Error(`Missing fallback: ${visual.figure.path}`);
  for (const image of visual.images) {
    if (
      image.scope === "product-illustration" &&
      !image.path.startsWith(`/hardware-images/renders/${kind}/`)
    )
      throw new Error(
        `Render stored under the wrong hardware category: ${image.path}`,
      );
    const full = await checkAsset(image.path);
    const thumb = await checkAsset(image.thumbnailPath);
    if (
      full.format !== "webp" ||
      full.width !== image.width ||
      full.height !== image.height ||
      thumb.format !== "webp" ||
      Math.max(thumb.width, thumb.height) > 96
    )
      throw new Error(
        `Invalid local image format or dimensions: ${image.path}`,
      );
  }
}

for (const { visual, kind } of entries) await check(visual, kind);
for (const entry of readdirSync(root, {
  recursive: true,
  withFileTypes: true,
})) {
  if (entry.isDirectory()) continue;
  const name = relative(root, join(entry.parentPath, entry.name))
    .split(sep)
    .join("/");
  const path = `/hardware-images/${name}`;
  if (!entry.isFile() || (!paths.has(path) && !figures.has(path)))
    throw new Error(`Unexpected public hardware asset: ${name}`);
}

const missing = entries
  .filter(({ visual }) => !visual.images.length)
  .map(({ id, name }) => ({ id, name }));
const listed = groupVariants(curatedParts).filter((variants) =>
  variants.every((part) => manifested.has(part.id)),
).length;

const selections = entries.map(
  ({ visual }) => displayHardwareVisual(visual).scope,
);
const count = (scope: (typeof selections)[number]) =>
  selections.filter((selection) => selection === scope).length;
console.log(
  JSON.stringify(
    {
      groupedListings: listed,
      componentVariants: curatedParts.length,
      accessories: accessoryCatalog.length,
      exactPhotographs: count("photograph"),
      manufacturerRenders: count("manufacturer-render"),
      renderedIllustrations: count("product-illustration"),
      aiIllustrations: count("ai-illustration"),
      representativeSvg: count("illustration"),
      representativeSvgFiles: figures.size,
      distinctAssetFiles: paths.size,
      uncoveredModels: missing.length,
      assetBytes: [...paths, ...figures].reduce(
        (total, path) => total + statSync("public" + path).size,
        0,
      ),
      missing: values.missing ? missing : undefined,
    },
    null,
    2,
  ),
);
if (missing.length) process.exitCode = 1;
