import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { curatedParts } from "@/features/catalog/model/curated";
import { groupVariants } from "@/features/catalog/model/variants";
import { accessoryCatalog } from "@/lib/hardware/accessories";
import { generatedVisuals } from "@/lib/hardware/generated-visuals";
import { renderedVisualIds } from "@/lib/hardware/rendered-visuals";
import {
  resolveAccessoryVisual,
  resolveHardwareVisual,
  type HardwareVisual,
} from "@/lib/hardware/visuals";

const { values } = parseArgs({ options: { missing: { type: "boolean" } } });
const root = "public/hardware-images";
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
      return `/hardware-images/figures/${name}`;
    }),
);

const entries = [
  ...curatedParts.map((part) => ({
    id: part.id,
    name: part.name,
    visual: resolveHardwareVisual(part.kind, part),
  })),
  ...accessoryCatalog.map((part) => ({
    id: part.id,
    name: part.name,
    visual: resolveAccessoryVisual(part),
  })),
];

const known = new Set(entries.map(({ id }) => id));
const manifested = new Set([
  ...renderedVisualIds,
  ...generatedVisuals.map(({ id }) => id),
]);
if (manifested.size !== renderedVisualIds.length + generatedVisuals.length)
  throw new Error("A hardware ID has multiple published illustrations.");
for (const id of manifested) {
  if (!known.has(id)) throw new Error(`Unknown hardware ID: ${id}`);
}

const paths = new Set<string>();
const content = new Map<string, string>();

async function check(visual: HardwareVisual) {
  if (!figures.has(visual.figure.path))
    throw new Error(`Missing fallback: ${visual.figure.path}`);
  const image = visual.image;
  if (!image) return;

  for (const [path, width, height] of [
    [image.path, image.width, image.height],
    [image.thumbnailPath, 96, 64],
  ] as const) {
    if (paths.has(path)) throw new Error(`Shared image path: ${path}`);
    paths.add(path);
    const bytes = readFileSync("public" + path);
    const metadata = await sharp(bytes).metadata();
    if (
      metadata.width !== width ||
      metadata.height !== height ||
      metadata.format !== "webp"
    )
      throw new Error(`Invalid illustration dimensions or format: ${path}`);
    const digest = createHash("sha256").update(bytes).digest("hex");
    const duplicate = content.get(digest);
    if (duplicate)
      throw new Error(
        `Duplicate illustration content: ${path} and ${duplicate}`,
      );
    content.set(digest, path);
  }
}

for (const { visual } of entries) await check(visual);
for (const path of readdirSync(root, { withFileTypes: true })) {
  if (path.isFile() && !paths.has(`/hardware-images/${path.name}`))
    throw new Error(`Unexpected public hardware asset: ${path.name}`);
}

const missing = entries
  .filter(({ visual }) => !visual.image)
  .map(({ id, name }) => ({ id, name }));
const listed = groupVariants(curatedParts).filter((variants) =>
  variants.every((part) => manifested.has(part.id)),
).length;

console.log(
  JSON.stringify(
    {
      groupedListings: listed,
      componentVariants: curatedParts.length,
      accessories: accessoryCatalog.length,
      renderedIllustrations: renderedVisualIds.length,
      aiIllustrations: generatedVisuals.length,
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
