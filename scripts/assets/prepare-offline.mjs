import { createHash } from "node:crypto";
import { glob, readFile, readdir } from "node:fs/promises";
import { sep } from "node:path";
import { build } from "esbuild";

const shared = {
  bundle: true,
  minify: true,
  platform: "browser",
  target: ["es2022"],
  logLevel: "warning",
};
await Promise.all([
  build({
    ...shared,
    entryPoints: ["src/features/offline/planner.ts"],
    outfile: "public/offline/planner.js",
  }),
  build({
    ...shared,
    entryPoints: ["src/features/optimizer/model/worker.ts"],
    outfile: "public/offline/optimizer.js",
  }),
]);

const figures = (await readdir("public/hardware-images/figures"))
  .filter((name) => name.endsWith(".svg"))
  .sort()
  .map((name) => `/hardware-images/figures/${name}`);
const images = (
  await Array.fromAsync(glob("**/*.webp", { cwd: "public/hardware-images" }))
)
  .map((name) => `/hardware-images/${name.split(sep).join("/")}`)
  .sort();
const digest = createHash("sha256");
for (const path of [
  "src/features/offline/service-worker.js",
  "public/offline/index.html",
  "public/offline/planner.css",
  "public/theme.js",
  "public/offline/planner.js",
  "public/offline/optimizer.js",
  "public/catalog-data/optimizer.json",
  "public/catalog-data/discovery.json",
  "public/catalog-data/LICENSE.txt",
  "public/catalog-data/UPSTREAM-NOTICE.md",
  "data/hardware/visuals/exact-visuals-v1.json",
  "data/hardware/visuals/rendered-visuals-v1.json",
  "data/hardware/visuals/generated-visuals-v1.json",
])
  digest.update(await readFile(path));
for (const path of [...figures, ...images]) {
  digest.update(path);
  digest.update(await readFile("public" + path));
}

await build({
  ...shared,
  entryPoints: ["src/features/offline/service-worker.js"],
  outfile: "public/sw.js",
  define: {
    __FIGURE_PATHS__: JSON.stringify(figures),
    __PUBLIC_CACHE_VERSION__: JSON.stringify(digest.digest("hex").slice(0, 20)),
  },
});
