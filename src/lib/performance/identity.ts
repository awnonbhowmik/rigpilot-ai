import type { Component } from "@/types/domain";
import type { z } from "zod";
import type { hardwareIdentity } from "@/schemas/benchmark-evidence";

type Identity = z.output<typeof hardwareIdentity>;
export type HardwareMatch =
  { ids: string[]; identity: Identity } | "ambiguous" | "unmatched";

// The archive supplies processor labels, not add-in board identifiers or VRAM telemetry.
const reviewedGpus = [
  ["NVIDIA GeForce RTX 4060", "GeForce RTX 4060", "NVIDIA", 8, "OPTIX"],
  ["NVIDIA GeForce RTX 5070", "GeForce RTX 5070", "NVIDIA", 12, "OPTIX"],
  ["NVIDIA GeForce RTX 5060", "GeForce RTX 5060", "NVIDIA", 8, "OPTIX"],
  ["AMD Radeon RX 7600", "Radeon RX 7600", "AMD", 8, "HIP"],
  ["AMD Radeon RX 7800 XT", "Radeon RX 7800 XT", "AMD", 16, "HIP"],
] as const;
const ambiguous =
  /^(?:nvidia )?geforce rtx (?:3060|4060 ti|5060 ti)$|^(?:amd )?radeon rx 9060 xt$/i;
const mobile = /laptop|mobile|\bmax[- ]?q\b/i;

function normalizeLabel(value: string) {
  return value
    .normalize("NFKC")
    .replace(/\((?:R|TM)\)|[®™]/gi, "")
    .replace(/^(?:\d+(?:st|nd|rd|th) Gen )/i, "")
    .replace(/\b(\d+)[ -]cores? processor\b|\bCPU @ [0-9.]+GHz\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function hardwareMatcher(parts: readonly Component[]) {
  const cpus = new Map<string, (typeof parts)[number][]>();
  for (const part of parts) {
    if (part.kind !== "cpu") continue;
    const model = part.name
      .replace(/\s+OEM\/Tray$/i, "")
      .replace(/Core (i[3579]) /, "Core $1-");
    const key = normalizeLabel(model);
    cpus.set(key, [...(cpus.get(key) ?? []), part]);
  }
  return (label: string, backend: string, threads?: number): HardwareMatch => {
    const observed = normalizeLabel(label);
    if (mobile.test(label) || ambiguous.test(observed)) return "ambiguous";
    if (backend === "CPU") {
      const candidates = cpus.get(observed);
      if (!candidates) {
        if (observed !== "amd ryzen 5 3600" || threads !== 12)
          return "unmatched";
        return {
          ids: ["blender-amd-ryzen-5-3600"],
          identity: {
            key: "amd-ryzen-5-3600",
            kind: "cpu",
            platform: "desktop",
            manufacturer: "AMD",
            model: "Ryzen 5 3600",
            scope: "exact-model",
          },
        };
      }
      if (candidates.length !== 1) return "ambiguous";
      const cpu = candidates[0];
      if (cpu.kind !== "cpu" || !cpu.threads || threads !== cpu.threads)
        return "ambiguous";
      return {
        ids: [cpu.id],
        identity: {
          key: cpu.id,
          kind: "cpu",
          platform: "desktop",
          manufacturer: cpu.manufacturer ?? "Unknown",
          model: cpu.name,
          scope: "exact-model",
        },
      };
    }
    const found = reviewedGpus.find(
      ([name, , , , expected]) =>
        expected === backend && normalizeLabel(name) === observed,
    );
    if (!found) return "unmatched";
    const [, model, manufacturer, vramGiB] = found;
    const ids = parts
      .filter(
        (part) =>
          part.kind === "gpu" &&
          part.graphicsProcessor === model &&
          part.gpuManufacturer === manufacturer &&
          part.memoryGiB === vramGiB &&
          !mobile.test(part.name),
      )
      .map(({ id }) => id);
    if (!ids.length) return "unmatched";
    return {
      ids,
      identity: {
        key: `${manufacturer.toLowerCase()}-${model.toLowerCase().replaceAll(" ", "-")}-desktop-${vramGiB}`,
        kind: "gpu",
        manufacturer,
        model,
        vramGiB,
        platform: "desktop",
        scope: "processor-family",
      },
    };
  };
}
