import { normalizeSocket } from "@/lib/catalog/categories";
import type { CompatibilityResult, Component } from "@/types/domain";
import type { CompatibilityEngine } from "./engine";

type Check = CompatibilityResult["checks"][number];

function check(
  rule: string,
  label: string,
  parts: (Component | undefined)[],
  result: boolean | undefined,
): Check {
  const sources = parts.flatMap((part) => part?.source ?? []);
  if (result === undefined)
    return {
      rule,
      sources,
      status: "insufficient-information",
      summary: `${label} needs a missing component or specification.`,
    };
  if (!result)
    return {
      rule,
      sources,
      status: "incompatible",
      summary: `${label} conflicts with the recorded specifications.`,
    };
  if (
    sources.some((source) => source.mode !== "external" || !source.verifiedAt)
  ) {
    return {
      rule,
      sources,
      status: "warning",
      summary: `${label} matches. Some evidence is illustrative or unverified.`,
    };
  }
  return {
    rule,
    sources,
    status: "verified",
    summary: `${label} matches the source-reviewed specifications.`,
  };
}

export const preliminaryCompatibility = {
  evaluate(parts: readonly Component[]): CompatibilityResult {
    const cpu = parts.find((part) => part.kind === "cpu");
    const board = parts.find((part) => part.kind === "motherboard");
    const memory = parts.filter((part) => part.kind === "memory");
    const enclosure = parts.find((part) => part.kind === "case");
    const gpu = parts.find((part) => part.kind === "gpu");
    const cpuMatches =
      cpu?.socket && board?.socket
        ? normalizeSocket(cpu.socket) === normalizeSocket(board.socket)
        : undefined;
    const boardRam = board?.memoryGeneration;
    const ramChecks = memory.length
      ? memory.map((kit, index) =>
          check(
            `memory-generation-${index + 1}`,
            `RAM generation for ${kit.name}`,
            [kit, board],
            kit.generation && boardRam
              ? kit.generation === boardRam
              : undefined,
          ),
        )
      : [check("memory-generation", "RAM generation", [board], undefined)];
    const fit =
      enclosure?.supportedMotherboardSizes && board?.formFactor
        ? enclosure.supportedMotherboardSizes.includes(board.formFactor)
        : undefined;
    const graphicsFit =
      gpu?.lengthMm !== undefined && enclosure?.maxGpuLengthMm !== undefined
        ? gpu.lengthMm <= enclosure.maxGpuLengthMm
        : undefined;
    const checks = [
      check("cpu-socket", "CPU socket", [cpu, board], cpuMatches),
      ...ramChecks,
      check(
        "motherboard-case",
        "Motherboard form factor",
        [board, enclosure],
        fit,
      ),
      check(
        "gpu-clearance",
        "Graphics card clearance",
        [gpu, enclosure],
        graphicsFit,
      ),
    ];
    const priorities = [
      "incompatible",
      "insufficient-information",
      "warning",
      "verified",
    ] as const;
    return {
      overall:
        priorities.find((status) =>
          checks.some((item) => item.status === status),
        ) ?? "insufficient-information",
      checks,
    };
  },
} satisfies CompatibilityEngine;
