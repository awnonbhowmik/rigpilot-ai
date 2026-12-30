import { readdirSync, readFileSync, statSync } from "node:fs";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { curatedParts } from "@/features/catalog/model/curated";
import { groupVariants } from "@/features/catalog/model/variants";
import { accessoryCatalog } from "@/lib/hardware/accessories";
import { referenceImages } from "@/lib/hardware/catalog-photos";
import { generatedVisuals } from "@/lib/hardware/generated-visuals";
import { reviewedImages } from "@/lib/hardware/images";
import {
  resolveAccessoryVisual,
  resolveHardwareVisual,
  type HardwareVisual,
} from "@/lib/hardware/visuals";

const { values } = parseArgs({ options: { missing: { type: "boolean" } } });
const root = "public/hardware-images/figures";
const figures = new Set(
  readdirSync(root)
    .filter((name) => name.endsWith(".svg"))
    .map((name) => {
      const file = readFileSync(`${root}/${name}`, "utf8");
      if (
        !file.includes('viewBox="0 0 240 132"') ||
        /<script|<foreignObject|https?:[^/]/i.test(file)
      )
        throw new Error(`Invalid illustration ${name}`);
      return `/hardware-images/figures/${name}`;
    }),
);
const known = new Set(curatedParts.map(({ id }) => id));
for (const { id } of reviewedImages) {
  if (!known.has(id))
    throw new Error(`Photo identity is outside the curated snapshot: ${id}`);
}
for (const { id } of generatedVisuals) {
  if (!known.has(id))
    throw new Error(
      `Illustration identity is outside the curated snapshot: ${id}`,
    );
}
const assets = [
  ...reviewedImages.map(({ productImage }) => productImage),
  ...Object.values(referenceImages),
  ...generatedVisuals,
];
const paths = new Set(
  assets.flatMap(({ path, thumbnailPath }) => [path, thumbnailPath]),
);
for (const asset of assets) {
  const [full, small] = await Promise.all([
    sharp("public" + asset.path).metadata(),
    sharp("public" + asset.thumbnailPath).metadata(),
  ]);
  if (
    full.width !== asset.width ||
    full.height !== asset.height ||
    small.width > 96 ||
    small.height > 96 ||
    small.format !== "webp"
  ) {
    throw new Error(`Invalid image size or thumbnail: ${asset.path}`);
  }
}

function checkedVisual(visual: HardwareVisual) {
  if (!figures.has(visual.figure.path))
    throw new Error(`Missing figure: ${visual.figure.path}`);
  return visual;
}

function coverage(visuals: HardwareVisual[]) {
  const exactPhotos = visuals.filter(
    ({ photo }) =>
      photo?.scope === "exact" &&
      (!photo.asset.origin || photo.asset.origin === "photograph"),
  ).length;
  const otherExact =
    visuals.filter(({ photo }) => photo?.scope === "exact").length -
    exactPhotos;
  const generatedIllustrations = visuals.filter(
    ({ generated }) => generated,
  ).length;
  const referencePhotos = visuals.filter(
    ({ photo, generated }) => photo?.scope === "reference" && !generated,
  ).length;
  const illustrationsShown =
    visuals.length -
    exactPhotos -
    otherExact -
    referencePhotos -
    generatedIllustrations;
  return {
    total: visuals.length,
    exactPhotos,
    otherExact,
    generatedIllustrations,
    referencePhotos,
    illustrationsShown,
    illustrationFallbacks: visuals.length,
  };
}

const real = curatedParts.map((part) =>
  checkedVisual(resolveHardwareVisual(part.kind, part)),
);
const accessories = accessoryCatalog.map((part) =>
  checkedVisual(resolveAccessoryVisual(part)),
);
const listings = groupVariants(curatedParts).map((items) => {
  const variants = items.map((part) =>
    checkedVisual(resolveHardwareVisual(part.kind, part)),
  );
  return variants.find(({ photo }) => photo?.scope === "exact") ?? variants[0];
});
console.log(
  JSON.stringify(
    {
      primary: coverage(real),
      listings: coverage(listings),
      accessories: coverage(accessories),
      coveragePercent: 100,
      figureFiles: figures.size,
      approvedAssetBytes: [...paths, ...figures].reduce(
        (sum, path) => sum + statSync("public" + path).size,
        0,
      ),
      missingExact: values.missing
        ? curatedParts
            .filter((_, index) => real[index].photo?.scope !== "exact")
            .map(({ id, name }) => ({ id, name }))
        : undefined,
    },
    null,
    2,
  ),
);
