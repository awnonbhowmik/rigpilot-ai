import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

const [directory] = process.argv.slice(2);
if (!directory)
  throw new Error("Pass the directory containing the Blender PNG renders.");

async function json(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

const parts = await json("public/catalog-data/discovery.json");
const accessories = await json("data/hardware/accessories-v1.json");
const published = new Set([
  ...(await json("data/hardware/generated-visuals-v1.json")).map(
    ({ id }) => id,
  ),
  ...(await json("data/hardware/exact-visuals-v1.json")).map(({ id }) => id),
]);
const catalogIds = [...parts, ...accessories]
  .map(({ id }) => id)
  .filter((id) => !published.has(id))
  .sort();

for (let index = 0; index < catalogIds.length; index += 8) {
  await Promise.all(
    catalogIds.slice(index, index + 8).map(async (id) => {
      const image = sharp(resolve(directory, `${id}.png`));
      const { width, height } = await image.metadata();
      if (width !== 540 || height !== 360)
        throw new Error(`Expected 540 × 360 render for ${id}`);
      const path = `public/hardware-images/rendered-${id}`;
      await Promise.all([
        image.clone().webp({ quality: 79 }).toFile(`${path}.webp`),
        image.resize(96, 64).webp({ quality: 78 }).toFile(`${path}-thumb.webp`),
      ]);
    }),
  );
}
await writeFile(
  "data/hardware/rendered-visuals-v1.json",
  JSON.stringify(catalogIds, null, 2) + "\n",
);
console.log(`Packed ${catalogIds.length} original 3D illustrations.`);
