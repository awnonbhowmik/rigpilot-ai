import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { format } from "prettier";
import sharp from "sharp";

const [directory] = process.argv.slice(2);
if (!directory)
  throw new Error("Pass the directory containing the Blender PNG renders.");

async function json(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

const manifestDirectory = "data/hardware/visuals";
const parts = await json("public/catalog-data/discovery.json");
const accessories = await json("data/hardware/accessories-v1.json");
const published = new Set([
  ...(await json(`${manifestDirectory}/generated-visuals-v1.json`)).map(
    ({ id }) => id,
  ),
  ...(await json(`${manifestDirectory}/exact-visuals-v1.json`)).map(
    ({ id }) => id,
  ),
]);
const pending = [...parts, ...accessories].filter(
  ({ id }) => !published.has(id),
);
const byKind = Object.groupBy(pending, ({ kind }) => kind);
const groups = Object.fromEntries(
  Object.keys(byKind)
    .sort()
    .map((kind) => [kind, byKind[kind].map(({ id }) => id).sort()]),
);

for (const [kind, ids] of Object.entries(groups)) {
  const output = `public/hardware-images/renders/${kind}`;
  await mkdir(output, { recursive: true });
  for (let index = 0; index < ids.length; index += 8) {
    await Promise.all(
      ids.slice(index, index + 8).map(async (id) => {
        const image = sharp(resolve(directory, `${id}.png`));
        const { width, height } = await image.metadata();
        if (width !== 540 || height !== 360)
          throw new Error(`Expected 540 × 360 render for ${id}`);
        const path = `${output}/${id}`;
        await Promise.all([
          image.clone().webp({ quality: 79 }).toFile(`${path}.webp`),
          image
            .resize(96, 64)
            .webp({ quality: 78 })
            .toFile(`${path}-thumb.webp`),
        ]);
      }),
    );
  }
}
await writeFile(
  `${manifestDirectory}/rendered-visuals-v1.json`,
  await format(JSON.stringify(groups), { parser: "json" }),
);
console.log(`Packed ${pending.length} original 3D illustrations.`);
