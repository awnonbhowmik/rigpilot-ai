import type { Component } from "@/types/domain";
import { normalizeSearch } from "./categories";

type Kind = Component["kind"];
type Facet = {
  key: string;
  label: string;
  type: "text" | "number" | "boolean" | "list";
};
const term = (key: string, label: string): Facet => ({
  key,
  label,
  type: "text",
});
const num = (key: string, label: string): Facet => ({
  key,
  label,
  type: "number",
});
const flag = (key: string, label: string): Facet => ({
  key,
  label,
  type: "boolean",
});
const list = (key: string, label: string): Facet => ({
  key,
  label,
  type: "list",
});
export const commonFacets = [term("manufacturer", "Manufacturer")];
export const facets: Record<Kind, Facet[]> = {
  cpu: [
    term("socket", "Socket"),
    term("family", "Product family"),
    num("cores", "CPU cores"),
    num("threads", "Threads"),
    flag("integratedGraphics", "Integrated graphics"),
    list("supportedMemory", "Memory generation"),
    num("thermalDesignWatts", "CPU TDP (W)"),
    term("architecture", "Architecture"),
    term("platform", "Device platform"),
    num("releaseYear", "Release year"),
  ],
  gpu: [
    term("gpuManufacturer", "GPU manufacturer"),
    term("graphicsProcessor", "Graphics processor"),
    term("platform", "Device platform"),
    num("memoryGiB", "VRAM (GiB)"),
    term("memoryType", "VRAM type"),
    flag("cuda", "CUDA"),
    num("lengthMm", "Length (mm)"),
    num("slotsWide", "Slot width"),
    num("boardPowerWatts", "Board power (W)"),
    list("ports", "Display outputs"),
    num("maxDisplays", "Maximum displays"),
  ],
  motherboard: [
    term("socket", "Socket"),
    term("chipset", "Chipset"),
    term("formFactor", "Form factor"),
    term("memoryGeneration", "Memory generation"),
    num("maxMemoryGiB", "Maximum RAM (GiB)"),
    num("memorySlots", "DIMM slots"),
    num("m2Slots", "M.2 slots"),
    num("sataPorts", "SATA ports"),
    list("networking", "Networking"),
    list("usbPorts", "USB connections"),
  ],
  memory: [
    term("generation", "Memory generation"),
    num("capacityGiB", "Capacity (GiB)"),
    num("moduleCount", "Modules"),
    num("speedMtps", "Advertised transfer rate (MT/s)"),
    term("formFactor", "Form factor"),
    flag("ecc", "ECC"),
    num("casLatency", "CAS latency"),
  ],
  storage: [
    term("storageType", "Drive type"),
    term("interface", "Interface"),
    term("formFactor", "Form factor"),
    num("capacityGB", "Capacity (GB)"),
    num("rpm", "Rotational speed (RPM)"),
  ],
  psu: [
    num("capacityWatts", "Rated power (W)"),
    term("formFactor", "Form factor"),
    term("efficiencyCertification", "Efficiency certification"),
    term("modularity", "Cable modularity"),
    list("connectors", "Connectors"),
    num("lengthMm", "Length (mm)"),
  ],
  case: [
    term("formFactor", "Chassis type"),
    list("supportedMotherboardSizes", "Motherboard fit"),
    num("maxGpuLengthMm", "GPU clearance (mm)"),
    num("maxCoolerHeightMm", "Cooler clearance (mm)"),
    list("psuFormFactors", "PSU fit"),
    list("frontUsbPorts", "Front I/O"),
  ],
  cooling: [
    list("supportedSockets", "Supported sockets"),
    flag("liquidCooled", "Liquid cooling"),
    num("heightMm", "Height (mm)"),
    num("radiatorLengthMm", "Radiator length (mm)"),
    num("fanSizeMm", "Fan size (mm)"),
  ],
};
export const facetsFor = (kind?: Kind) => [
  ...commonFacets,
  ...(kind ? facets[kind] : []),
];
export const fold = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");
export function queryTerms(value: string) {
  const separated = normalizeSearch(value)
    .replace(/\b(rtx|gtx|rx|arc|ryzen|core|am|lga)(?=\d)/g, "$1 ")
    .replace(/\bgeforce\b/g, " ");
  return [...new Set(separated.match(/[a-z0-9]+/g) ?? [])].slice(0, 12);
}
export function hardwarePlatform(part: Component) {
  if (part.kind !== "cpu" && part.kind !== "gpu") return;
  const name = [
    part.name,
    part.model,
    part.kind === "gpu" ? part.graphicsProcessor : "",
  ].join(" ");
  if (
    /\b(laptop|mobile|notebook|max[- ]?q)\b|\b(?:i[3579]-?\d{4,5}|[3579]\d{3})(?:hx|hs|hk|h|u|p)\b/i.test(
      name,
    )
  )
    return "Mobile";
  if (
    (part.kind === "cpu" &&
      part.socket &&
      /^(?:am[345]|lga|str|fm)/i.test(part.socket)) ||
    (part.kind === "gpu" &&
      (part.lengthMm ||
        part.slotsWide ||
        (part.boardPowerWatts && part.powerConnectors?.length)))
  )
    return "Desktop";
}
export function productFamily(part: Component) {
  if (part.kind === "gpu")
    return (
      part.graphicsProcessor ??
      part.name.match(
        /\b(?:RTX|GTX|RX|Arc|Quadro)\s?[A-Z]?\d{3,4}(?:\s+(?:TI|SUPER|XT|XTX|GRE)){0,2}\b/i,
      )?.[0]
    );
  if (part.kind === "cpu")
    return part.name.match(
      /\b(?:Ryzen\s+(?:Threadripper|[3579])|Core\s+(?:Ultra\s+[3579]|i[3579])|Athlon|Pentium|Celeron)\b/i,
    )?.[0];
}
export function facetValue(part: Component, key: string): unknown {
  if (key === "family") return productFamily(part);
  if (key === "platform") return hardwarePlatform(part);
  return Object.getOwnPropertyDescriptor(part, key)?.value;
}
export function searchRank(part: Component, input: string) {
  const key = fold(input);
  if (!key) return 0;
  const identifiers = [
    part.name,
    part.model ?? "",
    ...(part.modelNumbers ?? []),
  ];
  const names = identifiers.map(fold);
  if (names.includes(key)) return 300;
  if (names.some((field) => field.startsWith(key))) return 200;
  const family = productFamily(part);
  if (family && fold(family) === key) return 180;
  const text = fold(
    [
      ...identifiers,
      part.manufacturer ?? "",
      family ?? "",
      part.kind === "gpu" ? (part.graphicsProcessor ?? "") : "",
      hardwarePlatform(part) ?? "",
    ].join(" "),
  );
  if (text.includes(key)) return 150;
  const terms = queryTerms(input);
  return terms.length && terms.every((word) => text.includes(word)) ? 100 : -1;
}

export type CatalogFilters = Record<
  string,
  { values?: string[]; min?: number; max?: number }
>;
export function matchesFacets(part: Component, filters: CatalogFilters) {
  return Object.entries(filters).every(([key, filter]) => {
    const value = facetValue(part, key);
    if (filter.min !== undefined || filter.max !== undefined) {
      if (
        typeof value !== "number" ||
        value < (filter.min ?? 0) ||
        value > (filter.max ?? Infinity)
      )
        return false;
    }
    if (!filter.values?.length) return true;
    const values = Array.isArray(value) ? value : [value];
    return values.some(
      (item) =>
        item !== undefined &&
        filter.values!.some((choice) => fold(String(item)) === fold(choice)),
    );
  });
}
export function facetOptions(parts: readonly Component[], kind?: Kind) {
  return Object.fromEntries(
    facetsFor(kind)
      .filter((field) => field.type !== "number")
      .map(({ key, type }) => {
        if (type === "boolean") return [key, ["true", "false"]];
        const values = new Map<string, { label: string; count: number }>();
        for (const part of parts) {
          if (kind && part.kind !== kind) continue;
          const value = facetValue(part, key);
          for (const entry of Array.isArray(value) ? value : [value]) {
            if (typeof entry !== "string") continue;
            const normalized = fold(entry);
            if (!normalized) continue;
            const existing = values.get(normalized);
            if (existing) existing.count++;
            else values.set(normalized, { label: entry, count: 1 });
          }
        }
        return [
          key,
          [...values.values()]
            .sort(
              (a, b) =>
                b.count - a.count || a.label.localeCompare(b.label, "en"),
            )
            .slice(0, 35)
            .map(({ label }) => label),
        ];
      }),
  );
}
export const capacityField: Partial<Record<Kind, string>> = {
  cpu: "cores",
  motherboard: "maxMemoryGiB",
  memory: "capacityGiB",
  gpu: "memoryGiB",
  storage: "capacityGB",
  psu: "capacityWatts",
  case: "maxGpuLengthMm",
  cooling: "heightMm",
};

export const categoryNames: Record<Kind, string> = {
  cpu: "Processors",
  gpu: "Graphics Cards",
  motherboard: "Motherboards",
  memory: "Memory",
  storage: "Storage",
  psu: "Power Supplies",
  case: "Cases",
  cooling: "CPU Cooling",
};
export const categorySlugs: Record<Kind, string> = {
  cpu: "processors",
  gpu: "graphics-cards",
  motherboard: "motherboards",
  memory: "memory",
  storage: "storage",
  psu: "power-supplies",
  case: "cases",
  cooling: "cpu-cooling",
};
export function keySpecs(part: Component): string[] {
  const pair = (value: number | undefined, unit: string) =>
    value === undefined ? undefined : `${value} ${unit}`;
  const rows = {
    cpu: () =>
      part.kind === "cpu"
        ? [
            part.socket,
            pair(part.cores, "cores"),
            pair(part.threads, "threads"),
          ]
        : [],
    gpu: () =>
      part.kind === "gpu"
        ? [
            pair(part.memoryGiB, "GiB VRAM"),
            part.memoryType,
            pair(part.lengthMm, "mm"),
          ]
        : [],
    motherboard: () =>
      part.kind === "motherboard"
        ? [part.socket, part.chipset, part.memoryGeneration, part.formFactor]
        : [],
    memory: () =>
      part.kind === "memory"
        ? [
            pair(part.capacityGiB, "GiB"),
            part.generation,
            pair(part.speedMtps, "MT/s"),
          ]
        : [],
    storage: () =>
      part.kind === "storage"
        ? [pair(part.capacityGB, "GB"), part.interface, part.formFactor]
        : [],
    psu: () =>
      part.kind === "psu"
        ? [
            pair(part.capacityWatts, "W"),
            part.efficiencyCertification,
            part.formFactor,
          ]
        : [],
    case: () =>
      part.kind === "case"
        ? [
            part.formFactor,
            part.supportedMotherboardSizes?.join(" / "),
            pair(part.maxGpuLengthMm, "mm GPU"),
          ]
        : [],
    cooling: () =>
      part.kind === "cooling"
        ? [
            part.liquidCooled === undefined
              ? undefined
              : part.liquidCooled
                ? "Liquid"
                : "Air",
            pair(part.radiatorLengthMm ?? part.heightMm, "mm"),
            part.supportedSockets?.slice(0, 3).join(" / "),
          ]
        : [],
  };
  return rows[part.kind]().filter((row): row is string => Boolean(row));
}
