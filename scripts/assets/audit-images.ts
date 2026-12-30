import { statSync } from "node:fs";
import { parseArgs } from "node:util";
import { curatedParts } from "@/features/catalog/model/curated";
import { reviewedImages } from "@/lib/hardware/images";

const { values } = parseArgs({ options: { missing: { type: "boolean" } } });
const assets = new Map(
  reviewedImages.map(({ id, productImage }) => [id, productImage]),
);
const bytes = reviewedImages.flatMap(({ productImage }) =>
  [productImage.path, productImage.thumbnailPath].map(
    (path) => statSync("public" + path).size,
  ),
);
const byCategory = Object.fromEntries(
  [...new Set(curatedParts.map(({ kind }) => kind))].map((kind) => {
    const products = curatedParts.filter((part) => part.kind === kind);
    const photos = products.filter(({ id }) => assets.has(id)).length;
    return [
      kind,
      { products: products.length, photos, missing: products.length - photos },
    ];
  }),
);
console.log(
  JSON.stringify(
    {
      products: curatedParts.length,
      photos: curatedParts.filter(({ id }) => assets.has(id)).length,
      approvedAssetBytes: bytes.reduce((sum, size) => sum + size, 0),
      byCategory,
      missing: values.missing
        ? curatedParts
            .filter(({ id }) => !assets.has(id))
            .map(({ id, name }) => ({ id, name }))
        : undefined,
    },
    null,
    2,
  ),
);
