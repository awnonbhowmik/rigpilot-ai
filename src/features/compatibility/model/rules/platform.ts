import { normalizeSocket } from "@/features/catalog/model/categories";
import {
  compare,
  fail,
  group,
  na,
  orderedVersion,
  pass,
  unknown,
  warn,
} from "../rule";

const processor = group("processor");
const firmware = group("firmware");

export const cpuSocket = processor(
  "cpu-socket",
  "CPU socket",
  "Choose a processor and board with the same socket.",
  ({ part }) => {
    const cpu = part("cpu");
    const board = part("motherboard");
    const specs = {
      cpu: cpu?.socket ?? "Unknown",
      board: board?.socket ?? "Unknown",
    };
    if (!cpu?.socket || !board?.socket)
      return unknown("CPU and motherboard socket", undefined, specs);
    return normalizeSocket(cpu.socket) === normalizeSocket(board.socket)
      ? pass("CPU socket matches the recorded specifications.", specs)
      : fail("CPU socket conflicts with the recorded specifications.", specs);
  },
);

export const platformRules = [
  cpuSocket,
  processor(
    "cpu-support",
    "Chipset and CPU support list",
    "Check the exact board model and revision against the manufacturer's CPU support list.",
    ({ part, field }) => {
      const cpu = part("cpu");
      const board = part("motherboard");
      const support = cpu && field(board, "cpuSupport", cpu);
      if (!support)
        return unknown("an exact manufacturer CPU support-list entry");
      if (!support.supported)
        return fail(
          "The evidence lists this exact CPU and motherboard combination as unsupported.",
        );
      if (support.chipset && !board?.chipset)
        return unknown("the chipset for this motherboard");
      if (support.chipset && support.chipset !== board?.chipset)
        return fail("The CPU support record applies to a different chipset.");
      const generation = field(cpu, "cpuGeneration");
      if (support.generation && !generation)
        return unknown("the CPU generation required by the support record");
      const verdict = compare(
        support.supported &&
          (!support.generation || generation === support.generation),
        "CPU support for this motherboard",
        {
          chipset: board?.chipset ?? "Unknown",
          generation: generation ?? cpu?.architecture ?? "Unknown",
        },
      );
      return {
        ...verdict,
        exactEvidence: !support.generation && !support.chipset,
      };
    },
  ),
  firmware(
    "bios-version",
    "Installed BIOS",
    "Confirm the installed BIOS and update using the exact board revision's manufacturer instructions if needed.",
    ({ part, field, input }) => {
      const cpu = part("cpu");
      const board = part("motherboard");
      const support = cpu && field(board, "cpuSupport", cpu);
      if (support?.supported === false)
        return na("The selected CPU is unsupported.");
      if (!support)
        return unknown("the exact CPU and board firmware support record");
      if (support.allFirmware)
        return {
          ...pass(
            "The board maker lists support across all published firmware for this processor.",
          ),
          exactEvidence: true,
        };
      if (!support.minBios)
        return unknown(
          "the documented minimum firmware or confirmation that all revisions support this CPU",
        );
      const installed = input.options.bios;
      const specs = {
        required: support.minBios,
        installed: installed ?? "Unknown",
        flashback:
          field(board, "flashback") ?? board?.biosFlashback ?? "Unknown",
      };
      if (!installed)
        return unknown(
          "installed BIOS version",
          "CPU support is conditional on the installed BIOS.",
          specs,
        );
      const comparison = orderedVersion(
        installed,
        support.minBios,
        support.biosOrder ?? field(board, "firmwareOrder"),
      );
      if (comparison === undefined)
        return unknown(
          "manufacturer ordering for both BIOS versions",
          undefined,
          specs,
        );
      return comparison
        ? {
            ...pass("The installed BIOS meets the documented minimum.", specs),
            exactEvidence: true,
          }
        : fail(
            specs.flashback === true
              ? "The board needs a BIOS update. Flashback is listed for this board."
              : "The board needs a BIOS update before it can boot with this CPU.",
            specs,
          );
    },
  ),
  processor(
    "graphics-source",
    "Graphics availability",
    "Choose a graphics card or a CPU with documented integrated graphics.",
    ({ part }) => {
      const gpu = part("gpu");
      if (gpu) return pass("A discrete graphics card is selected.");
      const cpu = part("cpu");
      if (cpu?.integratedGraphics === undefined)
        return unknown("a discrete card or documented integrated graphics");
      return cpu.integratedGraphics
        ? pass(
            "The CPU includes integrated graphics. Physical outputs are checked separately.",
          )
        : warn(
            "This CPU lacks integrated graphics. A headless system may need a separate GPU for setup.",
            undefined,
            "preference",
          );
    },
    "preferred",
  ),
];
