import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { createMemoryCatalog } from "@/features/catalog/model/memory-provider";
import { catalogSearchSchema } from "@/schemas/catalog";
import { componentSchema } from "@/schemas/domain";
import { compatibilityRules } from "@/features/compatibility/model/registry";
import type { CompatibilityContext } from "@/features/compatibility/model/context";
import sample from "../../public/catalog-data/sample.json";

const parts = sample.map((entry) => componentSchema.parse(entry));
const draft = [...new Set(parts.map(({ kind }) => kind))].map((kind) => ({
  part: parts.find((part) => part.kind === kind)!,
  quantity: kind === "memory" || kind === "storage" ? 2 : 1,
  locked: false,
}));
const context: CompatibilityContext = {
  draft,
  options: {
    ramGiB: { value: 64 },
    storageGB: { value: 2000 },
    vramGiB: { value: 12 },
    os: {
      family: "linux",
      distribution: "Ubuntu",
      kernel: "6.8",
      driver: "575.57",
    },
    cuda: { toolkit: "12.8", compute: 12 },
    displays: [{ quantity: 4 }],
    peripherals: [{ deviceId: "wacom-one-14-dtc141" }],
  },
};
const ms = (value: number) => Number(value.toFixed(4));
const samples = 2000;
function summary(times: number[]) {
  times.sort((a, b) => a - b);
  return {
    medianMs: ms(times[Math.floor(times.length / 2)]),
    p95Ms: ms(times[Math.ceil(times.length * 0.95) - 1]),
  };
}
function measure(work: () => unknown) {
  for (let i = 0; i < 100; i++) work();
  return summary(
    Array.from({ length: samples }, () => {
      const start = performance.now();
      work();
      return performance.now() - start;
    }),
  );
}
async function measureSearch(raw: unknown[]) {
  const provider = createMemoryCatalog("benchmark", raw);
  const query = catalogSearchSchema.parse({ name: "", pageSize: 24 });
  for (let i = 0; i < 100; i++) await provider.browse(query);
  const times = [];
  for (let i = 0; i < samples; i++) {
    const start = performance.now();
    await provider.browse(query);
    times.push(performance.now() - start);
  }
  return { parts: raw.length, ...summary(times) };
}
async function main() {
  const pilot = process.argv[2]
    ? (JSON.parse(await readFile(process.argv[2], "utf8")) as unknown[])
    : undefined;
  console.log(
    JSON.stringify(
      {
        runtime: process.version,
        samples,
        rules: compatibilityRules.length,
        byCategory: Object.fromEntries(
          [...new Set(compatibilityRules.map(({ category }) => category))].map(
            (category) => [
              category,
              compatibilityRules.filter((entry) => entry.category === category)
                .length,
            ],
          ),
        ),
        fullDraft: measure(() => compatibilityEngine.evaluate(context)),
        pageCandidates: measure(() =>
          parts.map((part) =>
            compatibilityEngine.evaluateCandidate(context, part),
          ),
        ),
        sampleSearch: await measureSearch(sample),
        ...(pilot ? { pilotSearch: await measureSearch(pilot) } : {}),
      },
      null,
      2,
    ),
  );
}
void main();
