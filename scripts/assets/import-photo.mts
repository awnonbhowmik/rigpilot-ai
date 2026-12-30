import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { z } from "zod";
import { reviewedImages, reviewedPhotoSchema } from "@/lib/hardware/images";
import catalog from "../../public/catalog-data/discovery.json" with { type: "json" };

const importRequest = z.strictObject({
  id: z.string(),
  name: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  input: z.string().min(1),
  crop: z
    .strictObject({
      left: z.int().nonnegative(),
      top: z.int().nonnegative(),
      width: z.int().positive(),
      height: z.int().positive(),
    })
    .optional(),
  alt: reviewedPhotoSchema.shape.alt,
  source: reviewedPhotoSchema.shape.source,
  sourceTitle: reviewedPhotoSchema.shape.sourceTitle.unwrap(),
  license: reviewedPhotoSchema.shape.license,
  credit: reviewedPhotoSchema.shape.credit,
  reviewedAt: z.iso.date(),
  origin: reviewedPhotoSchema.shape.origin,
});
const job = process.argv[2];
if (!job)
  throw new Error("Pass a JSON file containing reviewed local image imports.");
const requests = importRequest
  .array()
  .min(1)
  .max(100)
  .parse(JSON.parse(await readFile(job, "utf8")));
const ids = new Set(reviewedImages.map(({ id }) => id));
const paths = new Set(
  reviewedImages.map(({ productImage }) => productImage.path),
);
const newRows = [];
for (const { input, name, crop, id, ...evidence } of requests) {
  const path = `/hardware-images/${name}.webp`;
  if (!catalog.some((item) => item.id === id) || ids.has(id) || paths.has(path))
    throw new Error(
      `Expected a new image path and an unpictured exact catalog ID: ${id}`,
    );
  ids.add(id);
  paths.add(path);
  const thumbnailPath = path.replace(/\.webp$/, "-thumb.webp");
  let image = sharp(input).autoOrient();
  if (crop) image = image.extract(crop);
  const { data, info } = await image
    .resize({
      width: 720,
      height: 720,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 83 })
    .toBuffer({ resolveWithObject: true });
  const thumb = await sharp(data)
    .resize({ width: 96, height: 96, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  const productImage = reviewedPhotoSchema.parse({
    ...evidence,
    path,
    thumbnailPath,
    width: info.width,
    height: info.height,
    adaptation: crop
      ? "Cropped to the marked model, resized and encoded as WebP"
      : "Resized and encoded as WebP",
  });
  newRows.push({ id, productImage, data, thumb });
}
for (const { productImage, data, thumb } of newRows) {
  await writeFile("public" + productImage.path, data);
  await writeFile("public" + productImage.thumbnailPath, thumb);
}
await writeFile(
  "data/hardware/images-v1.json",
  JSON.stringify(
    [
      ...reviewedImages,
      ...newRows.map(({ id, productImage }) => ({ id, productImage })),
    ],
    null,
    2,
  ) + "\n",
);
