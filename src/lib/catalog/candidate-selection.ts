import { z } from "zod";
import { workloadSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import { hardwareCohorts } from "@/lib/hardware/cohorts";
import { reviewedRecordsFor } from "@/lib/hardware/status";
import { componentKinds, normalizeSocket } from "./categories";
import { fold, hardwarePlatform, productFamily } from "./discovery";

const integer = z.coerce.number().int().min(1).max(100_000).optional();
export const candidateHints = z.strictObject({
  socket: z.string().trim().min(1).max(40).optional(),
  cpuVendor: z.enum(["AMD", "Intel"]).optional(),
  gpuVendor: z.enum(["NVIDIA", "AMD", "Intel"]).optional(),
  memory: z.enum(["DDR4", "DDR5"]).optional(),
  form: z.enum(["mATX", "Mini-ITX", "ATX", "E-ATX"]).optional(),
  workload: workloadSchema.optional(),
  vram: integer,
  displays: integer,
  ram: integer,
  storage: integer,
  gpuLength: integer,
  cuda: z.boolean().default(false),
});
export type CandidateHints = z.input<typeof candidateHints>;
export function matchingCohortParts(hints: z.output<typeof candidateHints>) {
  return new Set(
    hardwareCohorts
      .filter(
        ({ workload, socket }) =>
          (!hints.socket ||
            normalizeSocket(hints.socket) === normalizeSocket(socket)) &&
          (workload === hints.workload ||
            (hints.workload === "linux" && workload === "development") ||
            (hints.cuda && workload === "machine-learning")),
      )
      .flatMap(({ parts }) => parts),
  );
}
export const candidateQuality: Record<Component["kind"], string[]> = {
  cpu: [
    "socket",
    "cores",
    "threads",
    "supportedMemory",
    "integratedGraphics",
    "thermalDesignWatts",
  ],
  gpu: [
    "graphicsProcessor",
    "gpuManufacturer",
    "memoryGiB",
    "lengthMm",
    "slotsWide",
    "boardPowerWatts",
    "powerConnectors",
    "ports",
    "maxDisplays",
  ],
  motherboard: [
    "socket",
    "chipset",
    "memoryGeneration",
    "formFactor",
    "memorySlots",
    "maxMemoryGiB",
    "m2Slots",
    "networking",
    "usbPorts",
  ],
  memory: [
    "generation",
    "capacityGiB",
    "moduleCount",
    "speedMtps",
    "formFactor",
    "voltage",
  ],
  storage: [
    "capacityGB",
    "interface",
    "storageType",
    "formFactor",
    "interfaceDetail",
  ],
  psu: [
    "capacityWatts",
    "formFactor",
    "connectors",
    "efficiencyCertification",
    "lengthMm",
  ],
  case: [
    "supportedMotherboardSizes",
    "maxGpuLengthMm",
    "maxCoolerHeightMm",
    "maxPsuLengthMm",
    "dimensions",
  ],
  cooling: [
    "supportedSockets",
    "liquidCooled",
    "heightMm",
    "radiatorLengthMm",
    "fanSizeMm",
  ],
};
function permits(part: Component, hints: z.output<typeof candidateHints>) {
  if (hardwarePlatform(part) === "Mobile") return false;
  if (
    (part.kind === "cpu" || part.kind === "motherboard") &&
    hints.socket &&
    part.socket &&
    normalizeSocket(part.socket) !== normalizeSocket(hints.socket)
  )
    return false;
  if (
    part.kind === "motherboard" &&
    hints.memory &&
    part.memoryGeneration &&
    part.memoryGeneration !== hints.memory
  )
    return false;
  if (
    part.kind === "memory" &&
    hints.memory &&
    part.generation &&
    part.generation !== hints.memory
  )
    return false;
  if (
    part.kind === "gpu" &&
    ((hints.cuda && part.cuda === false) ||
      (hints.vram && part.memoryGiB && part.memoryGiB < hints.vram) ||
      (hints.gpuLength && part.lengthMm && part.lengthMm > hints.gpuLength))
  )
    return false;
  return true;
}

export function shortlistCandidates(
  parts: readonly Component[],
  raw: CandidateHints,
  measured: ReadonlySet<string> = new Set(),
  perKind = 12,
) {
  const hints = candidateHints.parse(raw);
  const cohortParts = matchingCohortParts(hints);
  const production =
    hints.workload === "development" ||
    hints.workload === "linux" ||
    hints.workload === "rendering";
  function score(part: Component) {
    const known = candidateQuality[part.kind].reduce((sum, key) => {
      const value = Object.getOwnPropertyDescriptor(part, key)?.value;
      return (
        sum +
        Number(
          value !== undefined && (!Array.isArray(value) || value.length > 0),
        )
      );
    }, 0);
    let weight =
      known * 4 +
      (cohortParts.has(part.id) ? 10 : 0) +
      Math.min(8, reviewedRecordsFor(part.id).length * 2) +
      (part.modelNumbers?.length ? 2 : 0) +
      (part.source.verifiedAt ? 4 : 0) +
      (measured.has(part.id) ? 12 : 0);
    if (part.kind === "cpu")
      weight +=
        (hints.cpuVendor &&
        fold(part.manufacturer ?? "") === fold(hints.cpuVendor)
          ? 20
          : 0) +
        (production ? Math.min(part.cores ?? 0, 16) : 0) +
        (hints.displays && part.integratedGraphics ? 6 : 0);
    if (part.kind === "gpu") {
      const vendor = fold(part.gpuManufacturer ?? part.graphicsProcessor ?? "");
      weight +=
        (hints.cuda &&
        (part.cuda === true || /nvidia|geforce|rtx|gtx/.test(vendor))
          ? 24
          : 0) +
        (hints.gpuVendor && vendor.includes(fold(hints.gpuVendor)) ? 12 : 0);
      weight +=
        (hints.displays && part.maxDisplays !== undefined
          ? Math.min(hints.displays, part.maxDisplays) * 3
          : 0) +
        (hints.vram && part.memoryGiB && part.memoryGiB >= hints.vram ? 10 : 0);
    }
    if (
      part.kind === "motherboard" &&
      hints.form &&
      part.formFactor === hints.form
    )
      weight += 16;
    if (
      part.kind === "case" &&
      hints.form &&
      part.supportedMotherboardSizes?.includes(hints.form)
    )
      weight += 13;
    if (
      part.kind === "memory" &&
      hints.ram &&
      part.capacityGiB &&
      part.capacityGiB >= hints.ram / 2
    )
      weight += 12;
    if (
      part.kind === "storage" &&
      hints.storage &&
      part.capacityGB &&
      part.capacityGB >= hints.storage
    )
      weight += 12;
    return weight;
  }
  function group(part: Component) {
    switch (part.kind) {
      case "cpu":
        return [part.socket, part.manufacturer];
      case "gpu":
        return [productFamily(part) ?? part.gpuManufacturer, part.memoryGiB];
      case "motherboard":
        return [part.socket, part.formFactor, part.memoryGeneration];
      case "memory":
        return [part.generation, part.capacityGiB];
      case "storage":
        return [
          part.interface,
          part.capacityGB && Math.floor(Math.log2(part.capacityGB)),
        ];
      case "psu":
        return [
          part.formFactor,
          part.capacityWatts && Math.floor(part.capacityWatts / 150),
        ];
      case "case":
        return [
          part.formFactor,
          part.supportedMotherboardSizes?.[0],
          part.manufacturer,
        ];
      case "cooling":
        return [part.liquidCooled, part.radiatorLengthMm, part.manufacturer];
    }
  }
  return componentKinds.flatMap((kind) => {
    const ranked = parts
      .filter((part) => part.kind === kind && permits(part, hints))
      .map((part) => ({ part, score: score(part) }))
      .sort(
        (a, b) => b.score - a.score || a.part.id.localeCompare(b.part.id, "en"),
      );
    const cohorts = new Map<string, Component[]>();
    for (const { part } of ranked) {
      const id = JSON.stringify(group(part));
      const rows = cohorts.get(id) ?? [];
      rows.push(part);
      cohorts.set(id, rows);
    }
    const result: Component[] = [];
    for (
      let round = 0;
      result.length < perKind && result.length < ranked.length;
      round++
    )
      for (const rows of cohorts.values()) {
        if (rows[round]) result.push(rows[round]);
        if (result.length === perKind) break;
      }
    return result;
  });
}

export function hintsFromParams(query: URLSearchParams) {
  return {
    socket: query.get("socket") ?? undefined,
    cpuVendor: query.get("cpuVendor") ?? undefined,
    gpuVendor: query.get("gpuVendor") ?? undefined,
    workload: query.get("workload") ?? undefined,
    memory: query.get("memory") ?? undefined,
    form: query.get("form") ?? undefined,
    vram: query.get("vram") ?? undefined,
    displays: query.get("displays") ?? undefined,
    ram: query.get("ram") ?? undefined,
    storage: query.get("storage") ?? undefined,
    gpuLength: query.get("gpuLength") ?? undefined,
    cuda: query.get("cuda") === "true",
  };
}
