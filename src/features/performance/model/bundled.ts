import { publicBenchmarks } from "./dataset";

let snapshot: ReturnType<typeof load> | undefined;
async function load() {
  const data = await import("../../../../public/benchmark-data/blender.json");
  return publicBenchmarks.parse(data.default);
}
export function bundledBenchmarks() {
  return (snapshot ??= load());
}
