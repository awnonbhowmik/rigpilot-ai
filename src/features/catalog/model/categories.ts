import type { Component } from "@/types/domain";

export const componentKinds = [
  "cpu",
  "motherboard",
  "memory",
  "gpu",
  "storage",
  "psu",
  "case",
  "cooling",
] as const;

export const categoryLabels: Record<Component["kind"], string> = {
  cpu: "Processor",
  motherboard: "Motherboard",
  memory: "Memory",
  gpu: "Graphics card",
  storage: "Storage",
  psu: "Power supply",
  case: "Case",
  cooling: "CPU cooler",
};

export const specFilters = {
  cpu: { field: "socket", label: "CPU socket", type: "text" },
  motherboard: {
    field: "memoryGeneration",
    label: "RAM generation",
    type: "text",
  },
  memory: { field: "generation", label: "RAM generation", type: "text" },
  gpu: { field: "memoryGiB", label: "Minimum VRAM (GiB)", type: "minimum" },
  storage: {
    field: "capacityGB",
    label: "Minimum capacity (GB)",
    type: "minimum",
  },
  psu: {
    field: "capacityWatts",
    label: "Minimum wattage (W)",
    type: "minimum",
  },
  case: {
    field: "maxGpuLengthMm",
    label: "Minimum GPU clearance (mm)",
    type: "minimum",
  },
  cooling: {
    field: "supportedSockets",
    label: "Supported socket",
    type: "array",
  },
} as const;

export function normalizeSearch(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizeSocket(value: string) {
  return value.toUpperCase().replace(/\s+/g, "");
}
