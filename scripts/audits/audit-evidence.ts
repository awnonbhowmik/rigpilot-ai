import {
  displaySpec,
  specifications,
} from "@/features/catalog/model/specifications";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { componentSchema } from "@/schemas/domain";
import {
  evidenceBundleSchema,
  bundledEvidence,
} from "@/features/compatibility/model/evidence";
import type { Component } from "@/types/domain";
import snapshot from "../../public/catalog-data/discovery.json";
import benchmarks from "../../public/benchmark-data/blender.json";
import baseline from "../../data/compatibility/v1.json";

const { values } = parseArgs({
  options: {
    baseline: { type: "boolean" },
    snapshot: { type: "string" },
    benchmarks: { type: "string" },
    manufacturer: { type: "string" },
  },
});
const parts = componentSchema
  .array()
  .parse(
    values.snapshot
      ? JSON.parse(readFileSync(values.snapshot, "utf8"))
      : snapshot,
  );
const prior = values.manufacturer
  ? evidenceBundleSchema.parse(
      JSON.parse(readFileSync(values.manufacturer, "utf8")),
    )
  : undefined;
const pack = prior
  ? evidenceBundleSchema.parse({
      ...prior,
      records: [...baseline.records, ...prior.records],
    })
  : values.baseline
    ? evidenceBundleSchema.parse(baseline)
    : bundledEvidence;
const sampleBenchmarks = values.benchmarks
  ? (JSON.parse(readFileSync(values.benchmarks, "utf8")) as typeof benchmarks)
  : benchmarks;
const benchmarkIds = new Set(
  sampleBenchmarks.map(({ componentId }) => componentId),
);
const ordinary = (part: Component) => [
  ...specifications(part)
    .filter(({ value }) => displaySpec(value) === undefined)
    .map(({ label }) => label),
  ...(!part.manufacturer ? ["Manufacturer"] : []),
];
const available = (value: unknown) =>
  Array.isArray(value)
    ? value.length > 0
    : value !== null && value !== undefined;

function gates(part: Component) {
  const rows = pack.records.filter(
    ({ subjectId, status }) => subjectId === part.id && status === "reviewed",
  );
  const has = (field: keyof (typeof rows)[number]["facts"]) =>
    rows.some(({ facts }) => available(facts[field]));
  const checks: Record<string, boolean> = {};
  if (["cpu", "gpu", "motherboard"].includes(part.kind))
    checks.linux = rows.some(({ facts }) =>
      facts.osSupport?.some(({ family }) => family === "linux"),
    );
  if (part.kind === "cpu" || part.kind === "gpu")
    checks.benchmarkIdentity = benchmarkIds.has(part.id);
  if (part.kind === "cpu")
    Object.assign(checks, {
      socket: !!part.socket,
      memoryPopulation: has("memoryLimits"),
      integratedGraphics: part.integratedGraphics !== undefined,
    });
  if (part.kind === "motherboard")
    Object.assign(checks, {
      cpuSupport: rows.some(
        ({ relatedId, facts }) =>
          !!relatedId && facts.cpuSupport?.supported === true,
      ),
      biosRequirements: rows.some(
        ({ relatedId, facts }) =>
          !!relatedId &&
          !!(facts.cpuSupport?.minBios || facts.cpuSupport?.allFirmware),
      ),
      memoryLimit: part.maxMemoryGiB !== undefined || has("memoryMaxGiB"),
      memorySlots: part.memorySlots !== undefined,
      storagePorts: has("storagePorts"),
    });
  if (part.kind === "gpu")
    Object.assign(checks, {
      dimensions:
        !!(
          part.lengthMm &&
          part.dimensions?.heightMm &&
          part.dimensions?.widthMm
        ) || has("gpuDimensions"),
      activeDisplays: part.maxDisplays !== undefined || has("activeDisplays"),
      outputTopology: has("outputs"),
      gpuPower: part.boardPowerWatts !== undefined || has("sustainedWatts"),
    });
  if (part.kind === "memory")
    Object.assign(checks, {
      moduleCount: !!part.moduleCount,
      jedec: has("jedecMtps"),
    });
  if (part.kind === "storage")
    Object.assign(checks, {
      interface: !!(part.interface && part.interfaceDetail),
      physicalFormat: !!part.formFactor,
    });
  if (part.kind === "psu")
    Object.assign(checks, {
      connectorInventory: has("connectors"),
      connectorLabels: !!part.connectors?.length,
    });
  if (part.kind === "case")
    Object.assign(checks, {
      gpuClearance: !!part.maxGpuLengthMm || has("gpuClearanceMm"),
      coolerClearance: !!part.maxCoolerHeightMm || has("coolerClearanceMm"),
      psuClearance: !!part.maxPsuLengthMm || has("psuClearanceMm"),
      fanMountPositions: has("fanPositions"),
    });
  if (part.kind === "cooling")
    Object.assign(checks, {
      socket: !!part.supportedSockets?.length,
      dimensions: !!(part.heightMm || part.radiatorLengthMm),
      ramClearance: has("coolerRamClearanceMm"),
    });
  return checks;
}

function group(rows: Component[]) {
  const important: Record<string, number> = {};
  const unspecified: Record<string, number> = {};
  for (const part of rows) {
    for (const [key, present] of Object.entries(gates(part)))
      if (!present) important[key] = (important[key] ?? 0) + 1;
    for (const key of ordinary(part))
      unspecified[key] = (unspecified[key] ?? 0) + 1;
  }
  return {
    count: rows.length,
    missingPartNumber: rows.filter(({ modelNumbers }) => !modelNumbers?.length)
      .length,
    missingRuleInputs: important,
    missingDisplayedFields: unspecified,
  };
}

function by(key: (part: Component) => string) {
  return Object.fromEntries(
    [...new Set(parts.map(key))]
      .sort()
      .map((value) => [
        value,
        group(parts.filter((part) => key(part) === value)),
      ]),
  );
}
console.log(
  JSON.stringify(
    {
      version: pack.version,
      primaryParts: parts.length,
      catalogIncomplete: parts.filter((part) => ordinary(part).length).length,
      compatibilityRecords: pack.records.length,
      compatibilitySubjects: new Set(
        pack.records.map(({ subjectId }) => subjectId),
      ).size,
      benchmarkAggregates: sampleBenchmarks.length,
      benchmarkCatalogIdentities: parts.filter(({ id }) => benchmarkIds.has(id))
        .length,
      byCategory: by(({ kind }) => kind),
      byManufacturer: by(({ manufacturer }) => manufacturer ?? "Unknown"),
    },
    null,
    2,
  ),
);
