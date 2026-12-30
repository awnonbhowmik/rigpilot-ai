import {
  bundledEvidence,
  type Facts,
} from "@/features/compatibility/model/evidence";
import {
  displaySpec,
  specifications,
} from "@/features/catalog/model/specifications";
import type { Component } from "@/types/domain";

const groups = new Map<string, typeof bundledEvidence.records>();
for (const item of bundledEvidence.records) {
  const rows = groups.get(item.subjectId) ?? [];
  rows.push(item);
  groups.set(item.subjectId, rows);
}
export const reviewedRecordsFor = (id: string) => groups.get(id) ?? [];

const labels: Partial<Record<keyof Facts, string>> = {
  cpuSupport: "Exact CPU support",
  cpuGeneration: "CPU generation",
  cpuArchitecture: "CPU architecture",
  firmwareOrder: "Reviewed firmware order",
  flashback: "CPU-less firmware update",
  channels: "Memory channels",
  memoryLimits: "Memory population speeds",
  memoryMaxGiB: "Memory capacity",
  memoryFormFactors: "Memory module form factors",
  memoryProfiles: "Memory profiles",
  registered: "Registered memory support",
  stockCooler: "Boxed CPU cooler",
  usbDataPorts: "USB data ports",
  frontUsbHeaders: "Front USB headers",
  controllers: "Onboard controllers",
  outputs: "Physical display outputs",
  activeDisplays: "Simultaneous displays",
  gpuDimensions: "Graphics card dimensions",
  connectors: "Power connectors",
  powerCableNotes: "Shared cable constraints",
  peakWatts: "Peak component rating",
  expansionSlots: "Physical and electrical expansion slots",
  rearExpansionSlots: "Rear expansion slots",
  storagePorts: "Storage connections",
  storageLengthMm: "Drive length",
  storageKey: "M.2 connector key",
  fanPositions: "Additional case fan positions",
  gpuClearanceMm: "GPU length clearance",
  psuClearanceMm: "PSU clearance",
  coolerClearanceMm: "CPU cooler clearance",
  osSupport: "Operating system support",
  cuda: "CUDA compute capability",
  psuRecommendationWatts: "Recommended PSU rating",
};

export function partEvidence(part: Component) {
  const rows = reviewedRecordsFor(part.id);
  const factLabels = [
    ...new Set(
      rows.flatMap(({ facts }) =>
        Object.keys(facts).map((key) => labels[key as keyof Facts] ?? key),
      ),
    ),
  ];
  const missing = specifications(part)
    .filter(({ value }) => displaySpec(value) === undefined)
    .map(({ label }) => label);
  const conflicts: string[] = [];
  const maxMemory =
    part.kind === "cpu"
      ? part.memoryMaxGiB
      : part.kind === "motherboard"
        ? part.maxMemoryGiB
        : undefined;
  const maxima = [
    maxMemory,
    ...rows.map(({ facts }) => facts.memoryMaxGiB),
  ].filter((value) => value !== undefined);
  if (new Set(maxima).size > 1)
    conflicts.push(
      `Memory capacity sources report ${[...new Set(maxima)].join(" and ")} GB.`,
    );
  if (
    new Set(
      rows
        .filter(({ facts }) => facts.stockCooler !== undefined)
        .map(({ facts }) => JSON.stringify(facts.stockCooler)),
    ).size > 1
  )
    conflicts.push(
      "The sources disagree about the boxed cooler. Check the package SKU.",
    );
  return {
    rows,
    factLabels,
    missing,
    conflicts,
    status:
      part.source.mode === "user"
        ? "User-entered specifications"
        : part.source.mode === "demonstration"
          ? "Fictional fixture"
          : rows.some(({ status }) => status === "reviewed")
            ? "Reviewed manufacturer facts"
            : part.source.verifiedAt
              ? "Source-reviewed catalog facts"
              : "Catalog facts awaiting independent review",
  };
}
