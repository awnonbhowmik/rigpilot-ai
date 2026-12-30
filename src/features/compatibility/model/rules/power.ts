import type { Component } from "@/types/domain";
import type { Facts } from "../evidence";
import {
  compare,
  fail,
  group,
  na,
  pass,
  unknown,
  warn,
  type Evaluation,
} from "../rule";

const rule = group("power");
type Connectors = NonNullable<Facts["connectors"]>;
type Connector = keyof Connectors;
const labels: Record<string, Connector> = {
  "ATX 24-pin": "ATX24",
  "EPS 8-pin": "EPS8",
  "EPS 4-pin": "EPS4",
  "PCIe 8-pin": "PCIe8",
  "PCIe 6+2-pin": "PCIe8",
  "PCIe 6-pin": "PCIe6",
  "12VHPWR": "12VHPWR",
  "12V-2x6": "12V-2x6",
  SATA: "SATA",
};
function parsed(values: string[] | undefined): Connectors | undefined {
  if (!values) return;
  const result: Connectors = {};
  for (const value of values) {
    const match = /^(\d{1,2}) × (.+)$/.exec(value);
    if (!match || !Object.hasOwn(labels, match[2])) continue;
    const key = labels[match[2]];
    result[key] = (result[key] ?? 0) + Number(match[1]);
  }
  return result;
}

export function powerDemand({ part, field, entries, input }: Evaluation) {
  const cpu = part("cpu");
  const gpu = part("gpu");
  const board = part("motherboard");
  const cooler = part("cooling");
  const drives = entries("storage");
  const essential = [
    { part: cpu, quantity: 1 },
    { part: board, quantity: 1 },
    ...(gpu ? [{ part: gpu, quantity: 1 }] : []),
    ...(cooler ? [{ part: cooler, quantity: 1 }] : []),
    ...drives,
  ];
  const knownWatts = (peak: boolean) => {
    let watts = 0;
    const missing: string[] = [];
    for (const { part, quantity } of essential) {
      const amount = peak
        ? field(part, "peakWatts")
        : (field(part, "sustainedWatts") ??
          (part?.kind === "gpu" ? part.boardPowerWatts : undefined));
      if (amount === undefined)
        missing.push(part?.name ?? "CPU or motherboard");
      else watts += amount * quantity;
    }
    if (input.options.fanCount) missing.push("separate case fans");
    if (!cooler && cpu) {
      const stock = field(cpu, "stockCooler");
      const amount = peak
        ? field(stock?.id, "peakWatts")
        : field(stock?.id, "sustainedWatts");
      if (amount === undefined) missing.push("CPU cooler");
      else watts += amount;
    }
    return { watts, missing };
  };
  const sustained = knownWatts(false);
  const peak = knownWatts(true);
  const assumptions = input.options.powerAssumptions;
  return {
    sustained,
    peak,
    assumptions,
    estimated:
      assumptions !== undefined
        ? sustained.watts + assumptions.auxiliaryWatts
        : undefined,
    estimatedPeak:
      assumptions?.peakAllowanceWatts === undefined
        ? undefined
        : sustained.watts +
          assumptions.auxiliaryWatts +
          assumptions.peakAllowanceWatts,
  };
}

export const powerRules = [
  rule(
    "psu-capacity",
    "PSU rated capacity",
    "Select a PSU that meets documented sustained load and manufacturer minimum capacity.",
    (evaluation) => {
      const psu = evaluation.part("psu");
      const gpu = evaluation.part("gpu");
      const capacity = psu?.capacityWatts;
      const recommendation = evaluation.field(gpu, "psuRecommendationWatts");
      const { sustained } = powerDemand(evaluation);
      const specs = {
        ratedWatts: capacity ?? "Unknown",
        documentedSustainedWatts: sustained.watts,
        gpuRecommendedWatts: recommendation ?? "Unknown",
      };
      if (capacity === undefined)
        return unknown("PSU rated capacity", undefined, specs);
      if (capacity < sustained.watts)
        return fail(
          "The recorded sustained loads alone exceed the PSU rating.",
          specs,
        );
      if (recommendation !== undefined && capacity < recommendation)
        return fail(
          "The PSU rating is below the graphics card manufacturer's stated minimum.",
          specs,
        );
      if (sustained.missing.length || (gpu && recommendation === undefined))
        return unknown(
          "the remaining component loads and any GPU-specific minimum",
          undefined,
          specs,
        );
      return pass(
        "The documented sustained load and GPU minimum fit within the PSU rating. Peak demand is checked separately.",
        specs,
      );
    },
  ),
  rule(
    "psu-peak",
    "Peak demand and engineering estimate",
    "Record component peak loads or document an explicit auxiliary load and transient allowance for planning.",
    (evaluation) => {
      const capacity = evaluation.part("psu")?.capacityWatts;
      const { sustained, peak, estimated, estimatedPeak, assumptions } =
        powerDemand(evaluation);
      const specs = {
        documentedPeakSubtotalWatts: peak.watts,
        documentedSustainedSubtotalWatts: sustained.watts,
        estimatedSustainedWatts: estimated ?? "Unknown",
        estimatedPeakWatts: estimatedPeak ?? "Unknown",
        auxiliaryWatts: assumptions?.auxiliaryWatts ?? "Unspecified",
        transientAllowanceWatts:
          assumptions?.peakAllowanceWatts ?? "Unspecified",
        ratedWatts: capacity ?? "Unknown",
        estimatedHeadroomWatts:
          capacity !== undefined && estimated !== undefined
            ? capacity - estimated
            : "Unknown",
      };
      if (capacity !== undefined && !peak.missing.length) {
        if (capacity < peak.watts)
          return unknown(
            "PSU transient capacity",
            "The documented peak envelope exceeds the PSU continuous rating. Verify transient capability with the PSU manufacturer.",
            specs,
          );
        return pass(
          "The rated capacity covers the sum of documented peak loads. PSU transient capability is a separate specification.",
          specs,
        );
      }
      if (estimated !== undefined)
        return warn(
          "This planning estimate adds user-entered allowances to the documented subtotal. Unrecorded loads and transients remain uncertain.",
          specs,
          "estimate",
        );
      return unknown(
        "documented component peak loads or a planning allowance",
        undefined,
        specs,
      );
    },
  ),
  rule(
    "psu-connectors",
    "Dedicated PSU connectors",
    "Use the exact approved cables and connector types for the PSU, motherboard, GPU and drives.",
    ({ part, field, entries }) => {
      const board = part("motherboard");
      const gpu = part("gpu");
      const psu = part("psu");
      const capacity = field(psu, "connectors") ?? parsed(psu?.connectors);
      const boardNeed = field(board, "connectors");
      const gpuNeed = gpu
        ? (field(gpu, "connectors") ?? parsed(gpu.powerConnectors))
        : {};
      const drives = entries("storage");
      const sata = drives
        .filter(
          ({ part }) =>
            part.interface === "SATA" &&
            /2\.5|3\.5/.test(part.formFactor ?? ""),
        )
        .reduce((sum, item) => sum + item.quantity, 0);
      const cooler = part("cooling");
      const coolerNeed = field(cooler, "connectors");
      const need: Connectors = {};
      for (const set of [
        boardNeed,
        gpuNeed,
        coolerNeed,
        sata ? { SATA: sata } : {},
      ]) {
        for (const [key, value] of Object.entries(set ?? {}) as [
          Connector,
          number,
        ][]) {
          need[key] = (need[key] ?? 0) + value;
        }
      }
      if (!capacity) return unknown("PSU connector inventory");
      if (
        Object.entries(need).some(
          ([key, value]) => (capacity[key as Connector] ?? 0) < value,
        )
      )
        return fail(
          "The PSU inventory lacks one or more exact required connector types.",
          {
            required: JSON.stringify(need),
            available: JSON.stringify(capacity),
          },
        );
      if (
        !boardNeed ||
        !gpuNeed ||
        (cooler?.liquidCooled && !coolerNeed) ||
        drives.some(({ part }) => !knownDrivePower(part))
      )
        return unknown(
          "all component connector requirements, including EPS and drive power",
          undefined,
          {
            required: JSON.stringify(need),
            available: JSON.stringify(capacity),
          },
        );
      return compare(true, "Dedicated power connectors", {
        required: JSON.stringify(need),
        available: JSON.stringify(capacity),
      });
    },
  ),
  rule(
    "power-limit",
    "Configured power limit",
    "Set an explicit planning allowance or reduce documented load to meet the power target.",
    (evaluation) => {
      const target = evaluation.input.options.maxEstimatedWatts;
      if (!target) return na("No operating power target was requested.");
      const { sustained, estimated } = powerDemand(evaluation);
      const specs = {
        limitWatts: target.value,
        documentedWatts: sustained.watts,
        estimatedWatts: estimated ?? "Unknown",
      };
      if (sustained.watts > target.value)
        return fail(
          "The documented sustained subtotal exceeds the requested power limit.",
          specs,
        );
      if (sustained.missing.length)
        return {
          ...unknown(
            "all sustained loads for the configured limit",
            undefined,
            specs,
          ),
          nature: "estimate",
        };
      return compare(
        sustained.watts <= target.value,
        "Documented sustained power",
        specs,
      );
    },
    (input) => input.options.maxEstimatedWatts?.importance ?? "required",
  ),
];

function knownDrivePower(part: Extract<Component, { kind: "storage" }>) {
  return (
    /\bM[.\s]?2\b/i.test(part.formFactor ?? "") ||
    (part.interface === "SATA" && /2\.5|3\.5/.test(part.formFactor ?? ""))
  );
}
