import {
  compare,
  fail,
  group,
  na,
  pass,
  unknown,
  type Evaluation,
} from "../rule";
import { memoryTotals } from "./memory";
import { networking } from "./software";

const rule = group("requirements");
export const requirementRules = [
  rule(
    "build-parts",
    "Build completeness",
    "Select the missing required hardware categories.",
    ({ input }) => {
      const required = [
        "cpu",
        "motherboard",
        "memory",
        "case",
        "psu",
        "storage",
      ];
      const missing = required.filter(
        (kind) => !input.draft.some(({ part }) => part.kind === kind),
      );
      return missing.length
        ? unknown(
            missing.join(", "),
            "The draft is missing required hardware categories.",
          )
        : pass(
            "All base hardware categories are represented. Cooling and graphics have separate checks.",
          );
    },
  ),
  rule(
    "ram-minimum",
    "Minimum RAM",
    "Choose memory kits that meet the requested total capacity.",
    ({ input, entries }) => {
      const minimum =
        input.options.ramGiB?.value ?? input.requirements?.minimums?.ramGiB;
      if (!minimum) return na("No minimum RAM was requested.");
      const kits = entries("memory");
      const total = memoryTotals(kits);
      const specs = { installedGiB: total.capacity, minimumGiB: minimum };
      return compare(
        total.capacity >= minimum
          ? true
          : kits.length && total.capacityKnown
            ? false
            : undefined,
        "Minimum RAM capacity",
        specs,
      );
    },
    (input) => input.options.ramGiB?.importance ?? "required",
  ),
  rule(
    "storage-minimum",
    "Minimum storage",
    "Select drives with enough combined capacity.",
    ({ input, entries }) => {
      const minimum =
        input.options.storageGB?.value ??
        input.requirements?.minimums?.storageGB;
      if (!minimum) return na("No minimum storage was requested.");
      const drives = entries("storage");
      const total = drives.reduce(
        (sum, { part, quantity }) => sum + (part.capacityGB ?? 0) * quantity,
        0,
      );
      return compare(
        total >= minimum
          ? true
          : drives.length &&
              drives.every(({ part }) => part.capacityGB !== undefined)
            ? false
            : undefined,
        "Minimum storage capacity",
        { installedGB: total, minimumGB: minimum },
      );
    },
    (input) => input.options.storageGB?.importance ?? "required",
  ),
  rule(
    "vram-minimum",
    "Minimum GPU VRAM",
    "Choose a GPU that meets the required dedicated VRAM capacity.",
    ({ input, part }) => {
      const minimum = input.options.vramGiB?.value;
      if (!minimum) return na("No minimum VRAM was requested.");
      const memory = part("gpu")?.memoryGiB;
      return compare(
        memory !== undefined ? memory >= minimum : undefined,
        "Minimum dedicated GPU memory",
        { availableGiB: memory ?? "Unknown", minimumGiB: minimum },
      );
    },
    (input) => input.options.vramGiB?.importance ?? "required",
  ),
  rule(
    "case-volume",
    "Maximum case volume",
    "Choose an enclosure within the requested external volume.",
    ({ part, input }) => {
      const maximum = input.options.maxCaseVolumeLitres?.value;
      if (!maximum) return na("No case volume limit was requested.");
      const { widthMm, heightMm, lengthMm } = part("case")?.dimensions ?? {};
      const volume =
        widthMm && heightMm && lengthMm
          ? (widthMm * heightMm * lengthMm) / 1_000_000
          : undefined;
      if (volume !== undefined && volume > maximum)
        return fail("The case exceeds the requested external volume.", {
          litres: volume,
          maximum,
        });
      return compare(
        volume !== undefined ? true : undefined,
        "External case volume",
        { litres: volume ?? "Unknown", maximum },
      );
    },
    (input) => input.options.maxCaseVolumeLitres?.importance ?? "required",
  ),
  rule(
    "requested-case-format",
    "Requested case form factor",
    "Choose the requested enclosure size or revise its importance.",
    ({ part, input }) => {
      const wanted = input.options.caseFormFactor;
      if (!wanted) return na("No case form factor was requested.");
      const sizes = ["Mini-ITX", "mATX", "ATX", "E-ATX"];
      const raw = part("case")?.formFactor ?? "";
      const size = /mini[ -]?itx/i.test(raw)
        ? "Mini-ITX"
        : /micro[ -]?atx|matx/i.test(raw)
          ? "mATX"
          : /e[ -]?atx/i.test(raw)
            ? "E-ATX"
            : /\batx\b/i.test(raw)
              ? "ATX"
              : undefined;
      return compare(
        size
          ? wanted.orSmaller
            ? sizes.indexOf(size) <= sizes.indexOf(wanted.value)
            : wanted.value === size
          : undefined,
        "Requested case format",
        {
          selected: size ?? "Unknown",
          requested: wanted.value,
          smallerAllowed: wanted.orSmaller,
        },
      );
    },
    (input) => input.options.caseFormFactor?.importance ?? "required",
  ),
  ...(["width", "height", "depth"] as const).map((axis) =>
    rule(
      `case-maximum-${axis}`,
      `Maximum case ${axis}`,
      "Choose an enclosure within the requested external dimensions.",
      ({ part, input }) => {
        const target = input.options.maxCaseDimensionsMm?.[axis];
        if (!target)
          return na("No maximum was requested for this case dimension.");
        const dimensions = part("case")?.dimensions;
        const actual =
          axis === "width"
            ? dimensions?.widthMm
            : axis === "height"
              ? dimensions?.heightMm
              : dimensions?.lengthMm;
        return compare(
          actual !== undefined ? actual <= target.value : undefined,
          `Maximum case ${axis}`,
          { actualMm: actual ?? "Unknown", maximumMm: target.value },
        );
      },
      (input) =>
        input.options.maxCaseDimensionsMm?.[axis]?.importance ?? "required",
    ),
  ),
  rule(
    "cpu-core-minimum",
    "Minimum CPU cores",
    "Choose a processor with enough documented cores.",
    ({ part, input }) => {
      const target = input.options.minCpuCores;
      if (!target) return na("No minimum core count was requested.");
      const actual = part("cpu")?.cores;
      return compare(
        actual !== undefined ? actual >= target.value : undefined,
        "Minimum CPU cores",
        { cores: actual ?? "Unknown", minimum: target.value },
      );
    },
    (input) => input.options.minCpuCores?.importance ?? "required",
  ),
  rule(
    "usb-data-minimum",
    "Minimum USB data ports",
    "Check the motherboard's usable USB data ports with the selected case.",
    ({ part, input, field }) => {
      const target = input.options.minUsbDataPorts;
      if (!target) return na("No minimum USB data port count was requested.");
      const ports = field(part("motherboard"), "usbDataPorts");
      return compare(
        ports !== undefined ? ports >= target.value : undefined,
        "Minimum USB data ports",
        { ports: ports ?? "Unknown", minimum: target.value },
      );
    },
    (input) => input.options.minUsbDataPorts?.importance ?? "required",
  ),
  rule(
    "networking-required",
    "Required networking",
    "Select a documented onboard controller or supported adapter.",
    (e: Evaluation) => networking(e, true),
  ),
  rule(
    "networking-preferred",
    "Preferred networking",
    "Check the desired controllers and driver support.",
    (e: Evaluation) => networking(e, false),
    "preferred",
  ),
];
