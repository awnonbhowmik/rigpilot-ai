import { normalizeSocket } from "@/features/catalog/model/categories";
import { compare, fail, group, na, pass, summarize, unknown } from "../rule";

const enclosure = group("enclosure");
const graphics = group("graphics");
const cooling = group("cooling");

export const motherboardCase = enclosure(
  "motherboard-case",
  "Motherboard form factor",
  "Use a case with a listed mount for the motherboard form factor.",
  ({ part }) => {
    const board = part("motherboard");
    const chassis = part("case");
    return compare(
      chassis?.supportedMotherboardSizes && board?.formFactor
        ? chassis.supportedMotherboardSizes.includes(board.formFactor)
        : undefined,
      "Motherboard form factor",
    );
  },
);

export const gpuClearance = graphics(
  "gpu-clearance",
  "GPU length",
  "Check the card and usable case length for the selected radiator position.",
  ({ part, field }) => {
    const card = part("gpu");
    const chassis = part("case");
    const measured = field(card, "gpuDimensions")?.lengthMm;
    const max = field(chassis, "gpuClearanceMm");
    if (
      measured !== undefined &&
      card?.lengthMm !== undefined &&
      card.lengthMm !== measured
    )
      return unknown("reconcile conflicting card length specifications");
    const length = measured ?? card?.lengthMm;
    const verdict = compare(
      length !== undefined && max !== undefined ? length <= max : undefined,
      "GPU length",
      {
        cardMm: length ?? "Unknown",
        caseMm: max ?? "Unknown",
      },
    );
    return { ...verdict, exactEvidence: measured !== undefined };
  },
);

export const physicalRules = [
  motherboardCase,
  {
    ...gpuClearance,
    run: (evaluation: Parameters<typeof gpuClearance.run>[0]) =>
      evaluation.part("gpu")
        ? gpuClearance.run(evaluation)
        : na("No discrete GPU is selected."),
  },
  graphics(
    "gpu-cross-section",
    "GPU width, height and slots",
    "Check the enclosure cross-section, connector clearance and rear expansion slots.",
    ({ part, field }) => {
      const gpu = part("gpu");
      if (!gpu) return na("No discrete GPU is selected.");
      const chassis = part("case");
      const actual = field(gpu, "gpuDimensions") ?? gpu.dimensions;
      const height = field(chassis, "gpuMaxHeightMm");
      const width = field(chassis, "gpuMaxWidthMm");
      const slots =
        field(chassis, "rearExpansionSlots") ?? chassis?.maxGpuSlots;
      return summarize(
        [
          compare(
            height !== undefined && actual?.heightMm !== undefined
              ? actual.heightMm <= height
              : undefined,
            "GPU height",
          ),
          compare(
            width !== undefined && actual?.widthMm !== undefined
              ? actual.widthMm <= width
              : undefined,
            "GPU width",
          ),
          compare(
            slots !== undefined && gpu.slotsWide !== undefined
              ? Math.ceil(gpu.slotsWide) <= slots
              : undefined,
            "GPU slot thickness",
          ),
        ],
        unknown("GPU clearance dimensions"),
      );
    },
  ),
  enclosure(
    "psu-form-factor",
    "PSU form factor",
    "Select a PSU form factor listed by the case manufacturer.",
    ({ part }) => {
      const psu = part("psu");
      const chassis = part("case");
      return compare(
        psu?.formFactor && chassis?.psuFormFactors
          ? chassis.psuFormFactors.some(
              (value) => value.toLowerCase() === psu.formFactor?.toLowerCase(),
            )
          : undefined,
        "PSU form factor",
      );
    },
  ),
  enclosure(
    "psu-length",
    "PSU length and drive cage",
    "Check actual PSU clearance with the required drive cage and cable routing.",
    ({ part, entries, field }) => {
      const psu = part("psu");
      const chassis = part("case");
      const cage = entries("storage").some(({ part }) =>
        /3\.5/.test(part.formFactor ?? ""),
      );
      const maximum = field(chassis, "psuClearanceMm");
      const applicable = cage ? field(chassis, "casePsuWithCageMm") : maximum;
      if (
        psu?.lengthMm !== undefined &&
        maximum !== undefined &&
        psu.lengthMm > maximum
      )
        return fail("The PSU exceeds even the case's recorded maximum length.");
      return compare(
        psu?.lengthMm !== undefined && applicable !== undefined
          ? psu.lengthMm <= applicable
          : undefined,
        cage ? "PSU length with the drive cage installed" : "PSU length",
        { psuMm: psu?.lengthMm ?? "Unknown", caseMm: applicable ?? "Unknown" },
      );
    },
  ),
  enclosure(
    "front-usb",
    "Front-panel USB headers",
    "Check the connector type and number of internal headers for the case ports.",
    ({ part, field }) => {
      const chassis = part("case");
      const board = part("motherboard");
      const required = field(chassis, "frontUsbHeaders");
      if (required?.length === 0)
        return na("The case does not require front USB headers.");
      const actual = field(board, "usbHeaders");
      return compare(
        required && actual
          ? required.every(
              (item) =>
                required.filter((key) => key === item).length <=
                actual.filter((key) => key === item).length,
            )
          : undefined,
        "Front-panel USB headers",
      );
    },
  ),
  cooling(
    "cooler-mount",
    "Cooler socket and mounting kit",
    "Confirm boxed cooler inclusion or acquire the manufacturer's documented socket mounting kit.",
    ({ part, field }) => {
      const cpu = part("cpu");
      const cooler = part("cooling");
      const stock = cooler ? undefined : field(cpu, "stockCooler");
      if (!cpu?.socket) return unknown("CPU socket for cooler installation");
      if (stock)
        return compare(
          normalizeSocket(stock.socket) === normalizeSocket(cpu.socket),
          "Boxed CPU cooler mounting",
        );
      if (stock === null)
        return unknown(
          "a separately selected cooler",
          "This CPU packaging does not include a cooler.",
        );
      if (!cooler?.supportedSockets)
        return unknown(
          "a selected cooler or evidence of an included boxed cooler",
        );
      if (
        !cooler.supportedSockets.some(
          (socket) => normalizeSocket(socket) === normalizeSocket(cpu.socket!),
        )
      )
        return fail("The cooler does not list the CPU socket.");
      const kit =
        field(cooler, "mountingKit", cpu) ?? field(cooler, "mountingKit");
      if (kit === "unavailable")
        return fail(
          "The required mounting hardware is unavailable for this cooler.",
        );
      if (kit === "required")
        return unknown(
          "availability of the required mounting kit",
          "A separate mounting kit is required.",
        );
      return compare(
        kit ? true : undefined,
        "Included mounting hardware for the CPU socket",
      );
    },
  ),
  cooling(
    "air-cooler-fit",
    "CPU cooler height and clearances",
    "Check case height, RAM height and motherboard component clearance for the selected cooler.",
    ({ part, field, entries }) => {
      const cpu = part("cpu");
      const chassis = part("case");
      const cooler = part("cooling");
      const board = part("motherboard");
      if (cooler?.radiatorLengthMm || cooler?.liquidCooled)
        return na("Radiator fit is evaluated separately.");
      const stock = cooler ? undefined : field(cpu, "stockCooler");
      const height = cooler?.heightMm ?? stock?.heightMm;
      const max = field(chassis, "coolerClearanceMm");
      if (height !== undefined && max !== undefined && height > max)
        return fail("The air cooler is taller than the case allows.", {
          height,
          max,
        });
      const limit =
        field(cooler ?? stock?.id, "coolerRamClearanceMm") ??
        field(board, "maxRamHeightMm", cooler);
      const overlap = board
        ? field(cooler ?? stock?.id, "boardClearance", board)
        : undefined;
      const memory = entries("memory").map(({ part }) =>
        field(part, "dimmHeightMm"),
      );
      return summarize(
        [
          compare(
            height !== undefined && max !== undefined
              ? height <= max
              : undefined,
            "CPU cooler height",
            { height: height ?? "Unknown", max: max ?? "Unknown" },
          ),
          compare(
            limit !== undefined &&
              memory.length &&
              memory.every((value) => value !== undefined)
              ? memory.every((value) => value! <= limit)
              : undefined,
            "Cooler and RAM clearance",
          ),
          compare(overlap, "Cooler and motherboard component clearance"),
        ],
        unknown("air cooler clearances"),
      );
    },
  ),
  cooling(
    "radiator-fit",
    "Radiator placement and GPU clearance",
    "Select a documented radiator position and verify the complete fan/radiator stack against the GPU.",
    ({ part, field, input }) => {
      const cooler = part("cooling");
      const chassis = part("case");
      const gpu = part("gpu");
      if (!cooler?.liquidCooled && !cooler?.radiatorLengthMm)
        return na("No radiator is selected.");
      const size = cooler.radiatorLengthMm;
      const mounts = field(chassis, "radiators");
      const stack = field(cooler, "radiatorStackMm");
      if (!size || !mounts)
        return unknown("radiator size and position-specific mounting limits");
      const compatible = mounts.filter(
        (mount) =>
          (!input.options.radiatorPosition ||
            mount.position === input.options.radiatorPosition) &&
          mount.sizesMm.includes(size),
      );
      if (!compatible.length)
        return fail(
          "No requested mounting position supports the radiator size.",
          { radiatorMm: size },
        );
      const candidates = compatible.filter(
        (mount) =>
          !(
            (stack !== undefined &&
              mount.maxStackMm !== undefined &&
              stack > mount.maxStackMm) ||
            (gpu?.lengthMm !== undefined &&
              mount.maxGpuLengthMm !== undefined &&
              gpu.lengthMm > mount.maxGpuLengthMm)
          ),
      );
      if (!candidates.length)
        return fail(
          "The radiator stack or GPU exceeds the limits for every applicable radiator mount.",
        );
      const verified = candidates.find(
        (mount) =>
          stack !== undefined &&
          mount.maxStackMm !== undefined &&
          (!gpu ||
            (gpu.lengthMm !== undefined && mount.maxGpuLengthMm !== undefined)),
      );
      return verified
        ? pass(
            `The ${verified.position} position accommodates the recorded radiator stack and selected graphics configuration.`,
          )
        : unknown("position-specific radiator stack and GPU clearance");
    },
  ),
  cooling(
    "fan-fit",
    "Fan mounting clearance",
    "Check case mount positions and fan size for the selected cooling arrangement.",
    ({ part, field, input }) => {
      const size = input.options.fanSizeMm;
      const quantity = input.options.fanCount;
      if (!size && !quantity)
        return na("No separate case fans were specified.");
      const mounts = field(part("case"), "fanMounts");
      if (!size || !quantity || !mounts)
        return unknown("case fan diameter, quantity and mount dimensions");
      if (part("cooling")?.radiatorLengthMm)
        return unknown("free fan positions after radiator installation");
      return compare(
        mounts
          .filter((item) => item.sizeMm === size)
          .reduce((sum, item) => sum + item.quantity, 0) >= quantity,
        "Fan mounting capacity",
      );
    },
  ),
  cooling(
    "cooling-support",
    "Documented CPU cooling recommendation",
    "Consult the cooler manufacturer for tested CPU support and the system airflow requirements.",
    ({ part, field }) => {
      const cpu = part("cpu");
      const cooler = part("cooling");
      if (!cpu) return unknown("selected processor");
      if (!cooler && field(cpu, "stockCooler"))
        return pass(
          "This CPU package documents an included cooler for stock operation.",
        );
      return compare(
        field(cooler, "cpuCoolingSupported", cpu),
        "Cooler manufacturer recommendation",
      );
    },
    "preferred",
  ),
];
