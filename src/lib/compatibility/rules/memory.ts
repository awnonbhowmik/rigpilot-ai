import {
  compare,
  fail,
  group,
  na,
  pass,
  summarize,
  unknown,
  warn,
  type Evaluation,
} from "../rule";

const rule = group("memory");

export function memoryTotals(entries: ReturnType<Evaluation["entries"]>) {
  let capacity = 0;
  let modules = 0;
  let capacityKnown = true;
  let modulesKnown = true;
  for (const { part, quantity } of entries) {
    if (part.kind !== "memory") continue;
    if (part.capacityGiB === undefined) capacityKnown = false;
    if (part.moduleCount === undefined) modulesKnown = false;
    capacity += (part.capacityGiB ?? 0) * quantity;
    modules += (part.moduleCount ?? 0) * quantity;
  }
  return { capacity, modules, capacityKnown, modulesKnown };
}

export const boardMemoryGeneration = rule(
  "memory-generation",
  "Motherboard DDR generation",
  "Select a kit of the motherboard's documented DDR generation.",
  ({ entries, part }) => {
    const kits = entries("memory");
    const board = part("motherboard");
    return summarize(
      kits.map(({ part }) =>
        compare(
          part.generation && board?.memoryGeneration
            ? part.generation === board.memoryGeneration
            : undefined,
          `DDR generation for ${part.name}`,
        ),
      ),
      unknown("RAM kit and motherboard DDR generations"),
    );
  },
);

export const memoryRules = [
  boardMemoryGeneration,
  rule(
    "cpu-memory-generation",
    "CPU-supported DDR generation",
    "Check which DDR generations the processor supports.",
    ({ entries, part }) => {
      const cpu = part("cpu");
      const kits = entries("memory");
      if (
        !cpu?.supportedMemory ||
        !kits.length ||
        kits.some(({ part }) => !part.generation)
      )
        return unknown("CPU and kit DDR generations");
      return compare(
        kits.every(({ part }) =>
          cpu.supportedMemory?.some((type) => type === part.generation),
        ),
        "CPU DDR generation",
      );
    },
  ),
  rule(
    "memory-slots",
    "DIMM slot capacity",
    "Reduce the number of modules or select a board with more slots.",
    ({ part, entries }) => {
      const kits = entries("memory");
      const slots = part("motherboard")?.memorySlots;
      const totals = memoryTotals(kits);
      const specs = { modules: totals.modules, slots: slots ?? "Unknown" };
      if (slots !== undefined && totals.modules > slots)
        return fail(
          "The documented DIMMs already exceed physical slots.",
          specs,
        );
      return compare(
        kits.length && totals.modulesKnown && slots !== undefined
          ? totals.modules <= slots
          : undefined,
        "DIMM module count",
        specs,
      );
    },
  ),
  rule(
    "memory-capacity",
    "RAM capacity limits",
    "Confirm total kit capacity against both documented limits.",
    ({ part, entries, field }) => {
      const kits = entries("memory");
      const board = field(part("motherboard"), "memoryMaxGiB");
      const cpu = field(part("cpu"), "memoryMaxGiB");
      const total = memoryTotals(kits);
      const specs = {
        giB: total.capacity,
        motherboardGiB: board ?? "Unknown",
        cpuGiB: cpu ?? "Unknown",
      };
      if (
        [board, cpu].some(
          (limit) => limit !== undefined && total.capacity > limit,
        )
      )
        return fail("Selected RAM exceeds a documented maximum.", specs);
      return compare(
        kits.length &&
          total.capacityKnown &&
          board !== undefined &&
          cpu !== undefined
          ? true
          : undefined,
        "CPU and motherboard RAM capacity",
        specs,
      );
    },
  ),
  rule(
    "memory-format",
    "DIMM form factor and buffering",
    "Check DIMM or SO-DIMM, ECC and buffering requirements for each selected kit.",
    ({ part, field, entries }) => {
      const board = part("motherboard");
      const cpu = part("cpu");
      const kits = entries("memory");
      const formats = field(board, "memoryFormFactors");
      const ecc = field(board, "ecc");
      const cpuEcc = field(cpu, "ecc");
      const registered = field(board, "registered");
      return summarize(
        kits.flatMap(({ part: kit }) => {
          const kitEcc = field(kit, "ecc");
          const kitRegistered = field(kit, "registered");
          return [
            compare(
              formats && kit.formFactor
                ? formats.some(
                    (item) =>
                      item.toLowerCase() === kit.formFactor?.toLowerCase(),
                  )
                : undefined,
              `Form factor for ${kit.name}`,
            ),
            compare(
              kitEcc === false
                ? true
                : kitEcc
                  ? ecc === false || cpuEcc === false
                    ? false
                    : ecc && cpuEcc
                  : undefined,
              `ECC support for ${kit.name}`,
            ),
            compare(
              kitRegistered !== undefined && registered !== undefined
                ? kitRegistered === registered
                : undefined,
              `Buffering for ${kit.name}`,
            ),
          ];
        }),
        unknown("memory module format, ECC and buffering"),
      );
    },
  ),
  rule(
    "memory-speed",
    "JEDEC speed and overclocking",
    "Check the CPU DIMM population table and use a common JEDEC profile where necessary.",
    ({ part, field, entries }) => {
      const cpu = part("cpu");
      const board = part("motherboard");
      const kits = entries("memory");
      const total = memoryTotals(kits);
      const limits = field(cpu, "memoryLimits");
      const matching = limits
        ?.slice()
        .sort((a, b) => a.maxModules - b.maxModules)
        .find((item) => total.modules <= item.maxModules);
      const profiles = field(board, "memoryProfiles");
      const voltages = field(board, "memoryVoltages");
      return summarize(
        kits.map(({ part: kit }) => {
          const jedec = field(kit, "jedecMtps");
          const specs = {
            modules: total.modules,
            advertisedMtps: kit.speedMtps ?? "Unknown",
            jedecMtps: jedec ?? "Unknown",
            documentedLimitMtps: matching?.mtps ?? "Unknown",
          };
          if (kit.voltage && voltages && !voltages.includes(kit.voltage))
            return warn(
              "The advertised profile voltage is outside recorded board profiles. Verify a common JEDEC profile.",
              specs,
            );
          if (
            kit.profiles?.length &&
            profiles &&
            !kit.profiles.some((profile) => profiles.includes(profile))
          )
            return warn(
              "The advertised XMP or EXPO profile is not listed for the board. Confirm a common fallback profile.",
              specs,
            );
          if (
            total.modulesKnown &&
            matching &&
            kit.speedMtps &&
            kit.speedMtps > matching.mtps
          )
            return warn(
              "This DIMM population may require a lower transfer rate than the advertised kit speed.",
              specs,
            );
          return matching &&
            total.modulesKnown &&
            jedec !== undefined &&
            jedec <= matching.mtps &&
            voltsVerified(kit.voltage, voltages) &&
            (!kit.profiles?.length ||
              profiles?.some((profile) => kit.profiles?.includes(profile)))
            ? pass(
                "The recorded JEDEC profile and DIMM population are within the documented limits.",
                specs,
              )
            : unknown(
                "JEDEC profiles, voltage, board overclock profiles and CPU population speed limits",
                undefined,
                specs,
              );
        }),
        unknown("memory kit speed and supported profiles"),
      );
    },
    "preferred",
  ),
  rule(
    "memory-population",
    "Mixed kits and channel population",
    "Use matched kits and follow the board's channel population diagram.",
    ({ part, field, entries }) => {
      const kits = entries("memory");
      if (kits.length > 1)
        return warn(
          "Different kits are installed. A common stable profile and timings need verification.",
        );
      if (!kits.length) return na("No memory kits have been selected.");
      const total = memoryTotals(kits);
      const channels = field(part("motherboard"), "channels");
      if (!channels || !total.modulesKnown)
        return unknown("DIMM channel layout and populated slots");
      if (total.modules % channels)
        return warn(
          "The module count cannot be balanced evenly across the documented channels.",
          { modules: total.modules, channels },
        );
      return pass(
        "The module count can be distributed evenly. Actual channel mode depends on correct slot placement.",
        { modules: total.modules, channels },
      );
    },
    "preferred",
  ),
];

function voltsVerified(
  voltage: number | undefined,
  supported: number[] | undefined,
) {
  return voltage !== undefined && supported?.includes(voltage);
}
