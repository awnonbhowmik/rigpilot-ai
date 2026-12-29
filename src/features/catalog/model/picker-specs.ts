import { reviewedRecordsFor } from "@/lib/hardware/status";
import type { Facts } from "@/features/compatibility/model/evidence";
import type { Component } from "@/types/domain";
import { displaySpec, specifications } from "./specifications";

const hardwareColumns: Record<
  Component["kind"],
  readonly [string, ...string[]][]
> = {
  cpu: [
    ["Socket", "socket"],
    ["Cores / threads", "cores", "threads"],
    ["Clock speeds", "baseClockGhz", "boostClockGhz"],
    ["Power / graphics", "thermalDesignWatts", "integratedGraphics"],
  ],
  gpu: [
    ["Processor / VRAM", "graphicsProcessor", "memoryGiB"],
    ["Board power", "boardPowerWatts"],
    ["Dimensions", "lengthMm", "slotsWide"],
    ["Displays / CUDA", "maxDisplays", "cuda"],
  ],
  motherboard: [
    ["Platform", "socket", "chipset", "formFactor"],
    ["Memory", "memoryGeneration", "memorySlots", "maxMemoryGiB"],
    ["Storage / network", "m2Slots", "networking"],
  ],
  memory: [
    ["Memory generation", "generation"],
    ["Kit", "capacityGiB", "moduleCount"],
    ["Speed / latency", "speedMtps", "casLatency"],
    ["Profiles", "profiles"],
  ],
  storage: [
    ["Capacity", "capacityGB"],
    ["Type / protocol", "storageType", "interface", "interfaceDetail"],
    ["Form factor", "formFactor"],
  ],
  psu: [
    ["Rated power", "capacityWatts"],
    ["Efficiency", "efficiencyCertification"],
    ["Format", "formFactor", "modularity"],
    ["Connectors", "connectors"],
  ],
  case: [
    ["Motherboard fit", "supportedMotherboardSizes"],
    ["Clearance", "maxGpuLengthMm", "maxCoolerHeightMm"],
    ["Radiators / volume", "radiators", "volume"],
  ],
  cooling: [
    ["Cooling type", "liquidCooled"],
    ["Sockets", "supportedSockets"],
    ["Height / radiator", "heightMm", "radiatorLengthMm"],
  ],
};

export const pickerColumns = (kind?: Component["kind"]) =>
  kind ? hardwareColumns[kind] : [];

export function pickerSpecs(part: Component) {
  const specs = new Map(
    specifications(part).map(({ field, label, value }) => [
      field,
      { label, value },
    ]),
  );
  const reviewed = reviewedRecordsFor(part.id).filter(
    ({ status, relatedId, productRevision }) =>
      status === "reviewed" && !relatedId && !productRevision,
  );
  function fact<K extends keyof Facts>(key: K) {
    const values = reviewed.flatMap(({ facts }) =>
      facts[key] === undefined ? [] : [facts[key]],
    );
    return values.length &&
      new Set(values.map((value) => JSON.stringify(value))).size === 1
      ? values[0]
      : undefined;
  }
  function set(
    field: string,
    label: string,
    value: string | number | undefined,
    reconcile = true,
  ) {
    if (value === undefined) return;
    const existing = specs.get(field)?.value;
    specs.set(field, {
      label,
      value:
        reconcile && existing !== undefined && existing !== value
          ? "Sources disagree"
          : value,
    });
  }
  if (part.kind === "gpu") {
    set("maxDisplays", "Active displays", fact("activeDisplays"));
    set("lengthMm", "Length (mm)", fact("gpuDimensions")?.lengthMm);
    const cuda = fact("cuda")?.compute;
    if (cuda !== undefined) set("cuda", "CUDA compute", cuda.toFixed(1), false);
  }
  if (part.kind === "memory") {
    const profiles = fact("memoryProfiles");
    if (profiles && !part.profiles?.length)
      specs.set("profiles", { label: "Memory profiles", value: profiles });
  }
  if (part.kind === "motherboard")
    set("maxMemoryGiB", "Maximum RAM (GiB)", fact("memoryMaxGiB"));
  if (part.kind === "psu") {
    const connectors = fact("connectors");
    if (connectors)
      set(
        "connectors",
        "Included terminals",
        Object.entries(connectors)
          .map(([type, count]) => `${count} × ${type}`)
          .join(", "),
        false,
      );
  }
  if (part.kind === "case") {
    set("maxGpuLengthMm", "GPU clearance (mm)", fact("gpuClearanceMm"));
    set(
      "maxCoolerHeightMm",
      "Cooler clearance (mm)",
      fact("coolerClearanceMm"),
    );
    const radiators = fact("radiators");
    if (radiators)
      set(
        "radiators",
        "Radiator positions",
        radiators
          .map(({ position, sizesMm }) => `${position} ${sizesMm.join("/")} mm`)
          .join(", "),
      );
    if (
      part.dimensions?.heightMm &&
      part.dimensions.widthMm &&
      part.dimensions.lengthMm
    ) {
      const litres =
        (part.dimensions.heightMm *
          part.dimensions.widthMm *
          part.dimensions.lengthMm) /
        1_000_000;
      set("volume", "External envelope", `${litres.toFixed(1)} L (calculated)`);
    }
  }
  if (part.kind === "cooling" && part.liquidCooled !== undefined)
    set("liquidCooled", "Type", part.liquidCooled ? "Liquid" : "Air", false);
  return hardwareColumns[part.kind].map(([heading, ...keys]) => ({
    heading,
    entries: keys.map((key) => {
      const item = specs.get(key);
      return {
        label:
          item?.label ??
          (key === "radiators" ? "Radiator positions" : "External envelope"),
        value: displaySpec(item?.value) ?? "Unknown",
      };
    }),
    sort:
      typeof specs.get(keys[0])?.value === "number"
        ? (specs.get(keys[0])!.value as number)
        : displaySpec(specs.get(keys[0])?.value),
  }));
}
