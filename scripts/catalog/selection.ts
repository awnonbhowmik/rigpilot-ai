import { open } from "node:fs/promises";
import { z } from "zod";
import manifest from "../../data/buildcores/manifest.json";

const selection = z
  .strictObject({
    revision: z.literal(manifest.revision),
    paths: z
      .array(
        z
          .string()
          .regex(
            /^open-db\/(CPU|GPU|Motherboard|RAM|Storage|PSU|PCCase|CPUCooler)\/[a-f0-9-]{36}\.json$/,
          ),
      )
      .min(1)
      .max(1000),
  })
  .refine(({ paths }) => new Set(paths).size === paths.length);

export async function selectedPaths(filename: string | undefined) {
  if (!filename) return manifest.paths;
  const file = await open(filename, "r");
  try {
    const buffer = Buffer.alloc(65_537);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead === buffer.length)
      throw new Error("Catalog selection exceeds 64 KiB");
    return selection.parse(JSON.parse(buffer.toString("utf8", 0, bytesRead)))
      .paths;
  } finally {
    await file.close();
  }
}
