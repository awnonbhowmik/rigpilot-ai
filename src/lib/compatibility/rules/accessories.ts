import { plannedAccessories } from "@/lib/hardware/accessories";
import { allocate } from "../allocation";
import { compare, group, na, summarize, unknown } from "../rule";
import { deviceOS, operatingSystem, supportFor } from "./software";

const enclosure = group("enclosure");
const devices = group("os");
export const accessoryRules = [
  enclosure(
    "accessory-fan-mounts",
    "Case fan positions",
    "Confirm unused positions, fan thickness, headers and radiator overlap in the case manual.",
    ({ input, part, field }) => {
      const fans = plannedAccessories(input.options).flatMap(
        ({ part, quantity }) =>
          part.kind === "fan"
            ? Array.from({ length: quantity }, (_, i) => ({
                ...part,
                unit: i + 1,
              }))
            : [],
      );
      if (!fans.length) return na("No separate case fans are selected.");
      const chassis = part("case");
      const positions = field(chassis, "fanPositions");
      if (!positions)
        return unknown("unoccupied model-specific case fan positions");
      if (part("cooling")?.liquidCooled)
        return unknown(
          "which reviewed case fan mounts remain free after the liquid cooler is installed",
        );
      const result = allocate(
        fans.map(({ name, unit, sizeMm }) => ({
          id: `${name} #${unit}`,
          choices: positions
            .filter(({ sizesMm }) => sizesMm.includes(sizeMm))
            .map(({ id }) => ({
              value: { id, groups: [] },
              conditional: sizeMm !== 120,
            })),
        })),
        [],
      );
      if (result.status === "impossible")
        return compare(
          false,
          "The selected fans and documented unoccupied mounts",
        );
      return unknown(
        "fan header count, clearance and mixed-size mounting",
        result.status === "assigned"
          ? "The selected fans fit separate documented mounting positions. Confirm clearances and power headers."
          : "Verify mixed-size mounting and fan power before purchase.",
      );
    },
  ),
  devices(
    "accessory-expansion-os",
    "USB expansion driver",
    "Verify this exact card hardware revision and driver on the installed operating system.",
    ({ input, field }) => {
      const cards = plannedAccessories(input.options).filter(
        ({ part }) => part.kind === "usb-card",
      );
      if (!cards.length)
        return na("No catalog USB expansion card is selected.");
      const os = operatingSystem(input);
      return summarize(
        cards.map(({ part }) =>
          supportFor(
            part.name,
            field(part.id, "osSupport"),
            deviceOS(os, part.id),
          ),
        ),
        unknown("USB expansion driver evidence"),
      );
    },
  ),
];
