import { allocate } from "../allocation";
import { plannedAccessories } from "@/lib/hardware/accessories";
import type { ValidatedContext } from "../context";

function expansionDemand(
  input: ValidatedContext,
): NonNullable<ValidatedContext["options"]["expansion"]> {
  return [
    ...(input.options.expansion ?? []),
    ...plannedAccessories(input.options).flatMap(({ part, quantity }) =>
      part.kind === "usb-card"
        ? [
            {
              name: part.name,
              quantity,
              lanes: 4,
              minElectricalLanes: 4,
              importance: "required" as const,
            },
          ]
        : [],
    ),
  ];
}
import {
  compare,
  fail,
  group,
  na,
  pass,
  summarize,
  unknown,
  warn,
} from "../rule";

const storage = group("storage");
const expansion = group("expansion");

export const topologyRules = [
  storage(
    "storage-assignment",
    "Storage ports and lane sharing",
    "Verify each port's protocol, key and size, and any ports disabled by CPU selection or occupied slots.",
    ({ entries, part, field, input }) => {
      const drives = entries("storage");
      const board = part("motherboard");
      const cpu = part("cpu");
      if (!drives.length) return unknown("a selected storage device");
      const bootId = input.options.bootDriveId;
      const generation = field(cpu, "cpuGeneration");
      if (bootId && !drives.some(({ part }) => part.id === bootId))
        return unknown("the selected boot drive");
      const classified = drives.flatMap(({ part, quantity }) => {
        const mount = /\bM[.\s]?2\b/i.test(part.formFactor ?? "")
          ? "M.2"
          : /2\.5|3\.5/i.test(part.formFactor ?? "")
            ? "cabled"
            : undefined;
        const specLength = /\b22(\d{2,3})\b/.exec(part.formFactor ?? "")?.[1];
        const length =
          field(part, "storageLengthMm") ??
          (specLength ? Number(specLength) : undefined);
        const key = field(part, "storageKey");
        return Array.from({ length: quantity }, (_, index) => ({
          part,
          mount,
          length,
          key,
          index,
        }));
      });
      const m2 = classified.filter((drive) => drive.mount === "M.2").length;
      const sata = classified.filter(
        (drive) => drive.mount === "cabled" && drive.part.interface === "SATA",
      ).length;
      if (board?.m2Slots !== undefined && m2 > board.m2Slots)
        return fail("There are more M.2 drives than documented M.2 slots.", {
          required: m2,
          available: board.m2Slots,
        });
      if (board?.sataPorts !== undefined && sata > board.sataPorts)
        return fail(
          "There are more cabled SATA drives than documented SATA ports.",
          { required: sata, available: board.sataPorts },
        );
      const ports =
        (cpu && field(board, "storagePorts", cpu)) ??
        field(board, "storagePorts");
      if (!ports)
        return unknown(
          "per-port storage topology, protocols, keying, CPU dependencies and sharing",
        );
      const limits = field(board, "shareLimits");
      const demands = classified.map(
        ({ part: drive, mount, length, key, index }) => ({
          id: `${drive.name} #${index + 1}`,
          choices: ports.flatMap((value) => {
            if (
              (mount && mount !== value.mount) ||
              (drive.interface && !value.protocols.includes(drive.interface)) ||
              (mount === "M.2" &&
                ((length !== undefined &&
                  value.lengthsMm &&
                  !value.lengthsMm.includes(length)) ||
                  (key && value.keys && !value.keys.includes(key)))) ||
              (cpu && value.cpuIds && !value.cpuIds.includes(cpu.id)) ||
              (generation &&
                value.unavailableCpuGenerations?.includes(generation)) ||
              (bootId === drive.id && index === 0 && value.boot === false)
            )
              return [];
            return [
              {
                value,
                conditional:
                  !mount ||
                  !drive.interface ||
                  (mount === "M.2" &&
                    (!length || !key || !value.lengthsMm || !value.keys)) ||
                  (!cpu && !!value.cpuIds) ||
                  (!generation && !!value.unavailableCpuGenerations) ||
                  (bootId === drive.id &&
                    index === 0 &&
                    value.boot === undefined) ||
                  (!!value.shareGroup &&
                    !limits?.some(({ id }) => id === value.shareGroup)),
              },
            ];
          }),
        }),
      );
      const result = allocate(demands, limits);
      if (result.status === "impossible")
        return fail(
          "No assignment satisfies drive protocol, size, key, boot and shared-port constraints.",
        );
      const specs = {
        assignment: result.slots.join("; ") || "Unresolved",
        bootDrive: bootId ?? "Not specified",
      };
      return result.status === "assigned"
        ? pass("Each selected drive has a separate compatible port.", specs)
        : unknown(
            "fully documented storage assignment",
            result.status === "bounded"
              ? "The bounded search could not finish this layout."
              : "An assignment depends on missing drive or board evidence.",
            specs,
          );
    },
  ),
  storage(
    "drive-bays",
    "Case drive bays",
    "Select a case with enough compatible bays or verify a supported mounting bracket.",
    ({ entries, part, field }) => {
      const drives = entries("storage");
      const enclosure = part("case");
      const bays = field(enclosure, "bays");
      if (!drives.length) return na("No drives are selected.");
      let small = 0;
      let large = 0;
      let unidentified = false;
      for (const { part: drive, quantity } of drives) {
        if (/2\.5/.test(drive.formFactor ?? "")) small += quantity;
        else if (/3\.5/.test(drive.formFactor ?? "")) large += quantity;
        else if (!/\bM[.\s]?2\b/i.test(drive.formFactor ?? ""))
          unidentified = true;
      }
      if (!small && !large && !unidentified)
        return na("The selected M.2 drives mount on the motherboard.");
      const specs = { bays2_5: small, bays3_5: large };
      if (bays && (small > bays.twoPointFive || large > bays.threePointFive))
        return fail(
          "The case lacks documented drive bays of the required sizes.",
          specs,
        );
      return compare(
        bays && !unidentified ? true : undefined,
        "Drive bay fit",
        specs,
      );
    },
  ),
  expansion(
    "expansion-topology",
    "PCIe slot assignment",
    "Check physical slots, electrical lanes, CPU allocation and spacing after installing the GPU.",
    ({ part, field, input }) => {
      const board = part("motherboard");
      const gpu = part("gpu");
      const cpu = part("cpu");
      const pcie = field(gpu, "gpuPcie");
      const catalogPcie = /PCIe\s*([1-8])(?:\.0)?\s*x\s*(\d+)/i.exec(
        gpu?.pcieInterface ?? "",
      );
      const gpuLanes =
        pcie?.lanes ?? (catalogPcie ? Number(catalogPcie[2]) : undefined);
      const required = expansionDemand(input).filter(
        (device) => device.importance === "required",
      );
      const devices = [
        ...(gpu
          ? [
              {
                id: gpu.name,
                lanes: gpuLanes,
                min: 1,
                bifurcation: undefined,
                gpu: true,
              },
            ]
          : []),
        ...required.flatMap((device) =>
          Array.from({ length: device.quantity }, (_, i) => ({
            id: `${device.name} #${i + 1}`,
            lanes: device.lanes,
            min: device.minElectricalLanes ?? device.lanes,
            bifurcation: device.bifurcation,
            gpu: false,
          })),
        ),
      ];
      if (!devices.length)
        return na(
          "No graphics card or mandatory expansion cards are selected.",
        );
      const slots = field(board, "expansionSlots");
      if (board?.pcieSlots !== undefined && devices.length > board.pcieSlots)
        return fail("Required expansion cards exceed the physical slot count.");
      if (!slots)
        return unknown("structured PCIe slots, electrical lanes and positions");
      const limits = field(board, "shareLimits");
      const gpuPositions = new Set<string>();
      const topology = slots.map((slot) => ({ ...slot, id: slot.id, slot }));
      const demands = devices.map((device) => ({
        id: device.id,
        choices: topology.flatMap((resource) => {
          const { slot } = resource;
          if (
            (device.lanes && device.lanes > slot.physicalLanes) ||
            (slot.electricalLanes !== undefined &&
              device.min > slot.electricalLanes) ||
            (device.bifurcation &&
              slot.bifurcation &&
              !slot.bifurcation.includes(device.bifurcation)) ||
            (slot.cpuIds && cpu && !slot.cpuIds.includes(cpu.id))
          )
            return [];
          const value = { ...resource, gpu: device.gpu };
          if (device.gpu) gpuPositions.add(slot.id);
          return [
            {
              value,
              conditional:
                !device.lanes ||
                slot.electricalLanes === undefined ||
                (!!device.bifurcation && !slot.bifurcation) ||
                (!cpu && !!slot.cpuIds) ||
                (!!slot.shareGroup &&
                  !limits?.some(({ id }) => id === slot.shareGroup)) ||
                (!!gpu &&
                  devices.length > 1 &&
                  (slot.position === undefined || gpu.slotsWide === undefined)),
            },
          ];
        }),
      }));
      const result = allocate(demands, limits, (left, right) => {
        const graphics = left.gpu ? left : right.gpu ? right : undefined;
        const other = left.gpu ? right : left;
        const front = graphics?.slot.position;
        const offset = other.slot.position;
        return (
          front !== undefined &&
          offset !== undefined &&
          gpu?.slotsWide !== undefined &&
          offset > front &&
          offset < front + Math.ceil(gpu.slotsWide)
        );
      });
      if (result.status === "impossible")
        return fail(
          "The cards cannot share the available PCIe slots. Check lane assignments and obstruction from GPU thickness.",
        );
      const specs = {
        assignment: result.slots.join("; ") || "Unresolved",
        plausibleGpuSlots: gpuPositions.size,
      };
      return result.status === "assigned"
        ? pass(
            "The selected cards have a documented physical and electrical slot assignment.",
            specs,
          )
        : unknown("complete PCIe topology and GPU spacing", undefined, specs);
    },
  ),
  expansion(
    "storage-expansion-sharing",
    "Shared storage and expansion lanes",
    "Check the selected M.2 and PCIe slot layout against cross-interface sharing and reduced lane widths.",
    ({ entries, field, part, input }) => {
      const board = part("motherboard");
      const drives = entries("storage");
      const cards = expansionDemand(input).filter(
        ({ importance }) => importance === "required",
      );
      if (
        !drives.some(({ part }) =>
          /\bM[.\s]?2\b/i.test(part.formFactor ?? ""),
        ) ||
        !cards.length
      )
        return na(
          "No additional expansion card shares a storage topology in this draft.",
        );
      const shared = field(board, "sharedStorageExpansion");
      if (!shared)
        return unknown("cross-interface sharing between M.2 and PCIe slots");
      if (!shared.length)
        return pass(
          "No storage and expansion lane sharing is documented in the supplied topology.",
        );
      return unknown(
        "the joint storage and expansion placement",
        "The manual documents shared storage and expansion lanes. Verify the actual port and slot placement.",
        {
          sharing: shared
            .map(
              (item) =>
                `${item.storage}/${item.slot}: ${item.mutuallyExclusive ? "exclusive" : item.concurrentLanes ? `x${item.concurrentLanes} concurrent` : "conditional"}`,
            )
            .join("; "),
        },
      );
    },
  ),
  expansion(
    "pcie-performance",
    "PCIe link generation and width",
    "Check the actual negotiated link and workload before treating a narrower connection as unsuitable.",
    ({ part, field, input }) => {
      const gpu = part("gpu");
      const requested = expansionDemand(input);
      const board = part("motherboard");
      if (!gpu && !requested.length)
        return na("No PCIe link performance has been requested.");
      const gpuLink = field(gpu, "gpuPcie");
      const slots = field(board, "expansionSlots");
      if (!slots || (gpu && !gpuLink))
        return unknown("PCIe link generation and width");
      const answers = requested.map((device) =>
        compare(
          slots.some(
            (slot) =>
              slot.physicalLanes >= device.lanes &&
              (slot.electricalLanes ?? 0) >=
                (device.minElectricalLanes ?? device.lanes) &&
              (slot.generation ?? 0) >= (device.generation ?? 0),
          ),
          `Preferred link for ${device.name}`,
        ),
      );
      if (gpuLink) {
        const matches = slots.filter(
          (slot) =>
            slot.physicalLanes >= gpuLink.lanes &&
            (slot.electricalLanes ?? 0) > 0,
        );
        if (
          !matches.length ||
          matches.every((slot) => slot.generation === undefined)
        )
          answers.push(unknown("the installed GPU link"));
        else if (
          matches.every(
            (slot) =>
              (slot.generation ?? 0) < (gpuLink.generation ?? 0) ||
              (slot.electricalLanes ?? 0) < gpuLink.lanes,
          )
        )
          answers.push(
            warn(
              "The GPU may negotiate a lower PCIe generation or width. The link difference alone is a performance limitation.",
            ),
          );
        else
          answers.push(
            pass(
              "A documented slot can support the GPU link width and generation.",
            ),
          );
      }
      return summarize(answers, na("No link capability was requested."));
    },
    "preferred",
  ),
];
