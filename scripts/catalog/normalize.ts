import { z } from "zod";
import {
  componentSchema,
  formFactor,
  memoryGeneration,
} from "@/schemas/domain";
import { normalizeSocket } from "@/features/catalog/model/categories";
import manifest from "../../data/catalog/manifest.json";

export const upstreamCategories = {
  CPU: "cpu",
  GPU: "gpu",
  Motherboard: "motherboard",
  RAM: "memory",
  Storage: "storage",
  PSU: "psu",
  PCCase: "case",
  CPUCooler: "cooling",
} as const;
const categorySchema = z.enum(upstreamCategories);
const upstreamRecord = z.looseObject({
  opendb_id: z.uuid(),
  metadata: z.looseObject({ name: z.string().trim().min(1).max(160) }),
});
const rec = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const array = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];
const name = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const result = value.trim().replace(/\s+/g, " ");
  return result &&
    result.length <= 160 &&
    !/^(?:unknown|n\/a|\?)$/i.test(result)
    ? result
    : undefined;
};
const positive = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
const int = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;
const nonnegative = (value: unknown) => (value === 0 ? 0 : int(value));
const bool = (value: unknown) =>
  typeof value === "boolean" ? value : undefined;
const stringList = (items: unknown) =>
  list(array(items).flatMap((value) => name(value) ?? []));
const list = <T>(items: T[]) =>
  items.length ? [...new Set(items)].slice(0, 32) : undefined;
const socket = (value: unknown) => {
  const normalized = name(value);
  return normalized ? normalizeSocket(normalized) : undefined;
};
const ram = (value: unknown) =>
  memoryGeneration.safeParse(name(value)?.toUpperCase()).data;
function size(value: unknown) {
  const aliases: Record<string, string> = {
    MICROATX: "mATX",
    MATX: "mATX",
    MINIITX: "Mini-ITX",
    ITX: "Mini-ITX",
    EATX: "E-ATX",
    ATX: "ATX",
  };
  return formFactor.safeParse(
    aliases[
      name(value)
        ?.toUpperCase()
        .replace(/[\s-]+/g, "") ?? ""
    ],
  ).data;
}
function dimensions(value: unknown) {
  const { length, depth, width, height } = rec(value);
  const result = {
    lengthMm: positive(length ?? depth),
    widthMm: positive(width),
    heightMm: positive(height),
  };
  return Object.values(result).some((value) => value !== undefined)
    ? result
    : undefined;
}
function productUrl(value: unknown) {
  const result = z.url({ protocol: /^https$/ }).safeParse(value);
  if (!result.success) return undefined;
  const url = new URL(result.data);
  if (url.username || url.password || !url.hostname.includes("."))
    return undefined;
  [...url.searchParams.keys()]
    .filter((key) => key.startsWith("utm_") || key === "srsltid")
    .forEach((key) => url.searchParams.delete(key));
  return url.href;
}
function counts(value: unknown, labels: Record<string, string>) {
  return list(
    Object.entries(rec(value)).flatMap(([key, amount]) => {
      const label = Object.hasOwn(labels, key) ? labels[key] : undefined;
      return label && int(amount) ? [`${amount} × ${label}`] : [];
    }),
  );
}
const gpuConnectors = {
  pcie_6_pin: "PCIe 6-pin",
  pcie_8_pin: "PCIe 8-pin",
  pcie_12VHPWR: "12VHPWR",
  pcie_12V_2x6: "12V-2x6",
};
const psuConnectors = {
  atx_24_pin: "ATX 24-pin",
  eps_8_pin: "EPS 8-pin",
  pcie_12vhpwr: "12VHPWR",
  pcie_12v_2x6: "12V-2x6",
  pcie_6_plus_2_pin: "PCIe 6+2-pin",
  sata: "SATA",
  molex_4_pin: "Molex",
  floppy_4_pin: "Floppy",
};
const displayPorts = {
  hdmi_2_2: "HDMI 2.2",
  hdmi_2_1: "HDMI 2.1",
  hdmi_2_1a: "HDMI 2.1a",
  hdmi_2_1b: "HDMI 2.1b",
  hdmi_2_0: "HDMI 2.0",
  hdmi_2_0a: "HDMI 2.0a",
  hdmi_2_0b: "HDMI 2.0b",
  displayport_2_1: "DisplayPort 2.1",
  displayport_2_1a: "DisplayPort 2.1a",
  displayport_2_1_b: "DisplayPort 2.1b",
  displayport_1_4a: "DisplayPort 1.4a",
  usb_c: "USB-C",
  dvi_d: "DVI-D",
  vga: "VGA",
};
const usbHeaders = {
  usb_2_0: "USB 2.0 header",
  usb_3_2_gen_1: "USB 3.2 Gen 1 header",
  usb_3_2_gen_2: "USB 3.2 Gen 2 header",
  usb_3_2_gen_2x2: "USB 3.2 Gen 2x2 header",
  usb_4: "USB4 header",
};

function hardwareSpecs(
  kind: keyof typeof upstreamCategories,
  raw: Record<string, unknown>,
) {
  switch (kind) {
    case "CPU": {
      const spec = rec(raw.specifications);
      const graphics = name(rec(spec.integratedGraphics).model);
      const performance = rec(rec(raw.clocks).performance);
      return {
        socket: socket(raw.socket),
        architecture: name(raw.microarchitecture),
        cores: int(rec(raw.cores).total),
        threads: int(rec(raw.cores).threads),
        baseClockGhz: positive(performance.base),
        boostClockGhz: positive(performance.boost),
        thermalDesignWatts: int(spec.tdp),
        ecc: bool(spec.eccSupport),
        memoryMaxGiB: int(rec(spec.memory).maxSupport),
        memoryChannels: int(rec(spec.memory).channels),
        integratedGraphics: graphics ? !/^none$/i.test(graphics) : undefined,
        graphicsModel:
          graphics && !/^none$/i.test(graphics) ? graphics : undefined,
        supportedMemory: list(
          array(rec(spec.memory).types).flatMap((type) => ram(type) ?? []),
        ),
      };
    }
    case "GPU":
      return {
        gpuManufacturer: name(raw.chipset_manufacturer),
        graphicsProcessor: name(raw.chipset),
        memoryGiB: int(raw.memory),
        memoryType: name(raw.memory_type),
        boardPowerWatts: int(raw.tdp),
        lengthMm: positive(raw.length),
        dimensions: dimensions(raw.dimensions_mm),
        slotsWide: positive(raw.total_slot_width),
        pcieInterface: name(raw.interface),
        powerConnectors: counts(raw.power_connectors, gpuConnectors),
        ports: counts(raw.video_outputs, displayPorts),
        maxDisplays: int(raw.max_simultaneous_displays),
        cuda: bool(raw.cuda),
      };
    case "Motherboard": {
      const memory = rec(raw.memory);
      const m2 = Array.isArray(raw.m2_slots) ? raw.m2_slots : undefined;
      const pcie = Array.isArray(raw.pcie_slots)
        ? raw.pcie_slots.map(rec)
        : undefined;
      const sata = rec(raw.storage_devices);
      const sataSix = nonnegative(sata.sata_6_gb_s);
      const sataThree = nonnegative(sata.sata_3_gb_s);
      const pcieCounts = pcie?.map(({ quantity }) => int(quantity));
      return {
        socket: socket(raw.socket),
        chipset: name(raw.chipset),
        formFactor: size(raw.form_factor),
        memoryGeneration: ram(memory.ram_type),
        memorySlots: int(memory.slots),
        maxMemoryGiB: int(memory.max),
        memorySpeedsMtps: list(
          array(memory.speeds).flatMap((value) => int(value) ?? []),
        ),
        m2Slots: m2?.length,
        m2Interfaces: list(
          m2?.flatMap((slot) => name(rec(slot).interface) ?? []) ?? [],
        ),
        sataPorts:
          sataSix !== undefined && sataThree !== undefined
            ? sataSix + sataThree
            : undefined,
        pcieSlots: pcieCounts?.every(
          (count): count is number => count !== undefined,
        )
          ? pcieCounts.reduce((a, b) => a + b, 0)
          : undefined,
        pcieInterfaces: list(
          pcie?.flatMap(({ gen, lanes }) =>
            name(gen) && int(lanes) ? [`PCIe ${gen} x${lanes}`] : [],
          ) ?? [],
        ),
        networking: list([
          ...array(raw.onboard_ethernet).flatMap(
            (entry) => name(rec(entry).speed) ?? [],
          ),
          ...(name(raw.wireless_networking)
            ? [name(raw.wireless_networking)!]
            : []),
        ]),
        usbPorts: list([
          ...(stringList(raw.back_panel_ports) ?? []).filter((port) =>
            /\bUSB/i.test(port),
          ),
          ...(counts(raw.usb_headers, usbHeaders) ?? []),
        ]),
        biosVersion: name(raw.bios_version),
        biosFlashback: bool(rec(raw.bios_features).flashback),
        ecc: bool(raw.ecc_support),
      };
    }
    case "RAM": {
      const modules = rec(raw.modules);
      return {
        generation: ram(raw.ram_type),
        capacityGiB: int(raw.capacity),
        moduleCount: int(modules.quantity),
        speedMtps: int(raw.speed),
        formFactor: name(raw.form_factor),
        casLatency: int(raw.cas_latency),
        ecc: z.enum(["ECC", "Non-ECC"]).safeParse(raw.ecc).success
          ? raw.ecc === "ECC"
          : undefined,
        registered: z
          .enum(["Registered", "Unbuffered"])
          .safeParse(raw.registered).success
          ? raw.registered === "Registered"
          : undefined,
        dimmHeightMm: positive(raw.height),
        voltage: positive(raw.voltage),
        profiles: stringList(raw.profile_support),
      };
    }
    case "Storage": {
      const details = name(raw.interface);
      return {
        storageType: z.enum(["SSD", "HDD"]).safeParse(raw.storage_type).data,
        capacityGB: int(raw.capacity),
        formFactor: name(raw.form_factor),
        rpm: int(raw.rpm ?? raw.rotation_speed),
        interfaceDetail: details,
        interface:
          raw.nvme === true || /\bNVMe\b/i.test(details ?? "")
            ? "NVMe"
            : /^SATA\b/i.test(details ?? "")
              ? "SATA"
              : /^SAS\b/i.test(details ?? "")
                ? "SAS"
                : undefined,
      };
    }
    case "PSU":
      return {
        capacityWatts: int(raw.wattage),
        formFactor: name(raw.form_factor),
        efficiencyCertification: name(raw.efficiency_rating),
        connectors: counts(raw.connectors, psuConnectors),
        modularity: name(raw.modular),
        lengthMm: positive(raw.length),
      };
    case "PCCase":
      return {
        supportedMotherboardSizes: list(
          array(raw.supported_motherboard_form_factors).flatMap(
            (factor) => size(factor) ?? [],
          ),
        ),
        maxGpuLengthMm: positive(raw.max_video_card_length),
        maxCoolerHeightMm: positive(raw.max_cpu_cooler_height),
        dimensions: dimensions(raw.dimensions_mm),
        formFactor: name(raw.form_factor),
        maxPsuLengthMm: positive(raw.max_psu_length),
        psuFormFactors: stringList(raw.supported_power_supply_form_factors),
        frontUsbPorts: stringList(raw.front_usb_ports),
      };
    case "CPUCooler":
      return {
        supportedSockets: list(
          array(raw.cpu_sockets).flatMap((value) => socket(value) ?? []),
        ),
        heightMm: positive(raw.height),
        radiatorLengthMm: positive(raw.radiator_size),
        liquidCooled: bool(raw.water_cooled),
        fanCount: int(raw.fan_quantity),
        fanSizeMm: positive(raw.fan_size),
      };
  }
}

export function normalizeOpenDbRecord(path: string, input: unknown) {
  const match = /^open-db\/([A-Za-z]+)\/([a-f0-9-]{36})\.json$/.exec(path);
  if (!match || !Object.hasOwn(upstreamCategories, match[1]))
    throw new Error("Unsupported source path");
  const category = match[1] as keyof typeof upstreamCategories;
  const parsed = upstreamRecord.parse(input);
  const sourceId = parsed.opendb_id.toLowerCase();
  if (sourceId !== match[2])
    throw new Error("Source identifier does not match the filename");
  const metadata = parsed.metadata;
  const modelNumbers = list(
    array(rec(parsed.identifiers).identifiers).flatMap((identifier) => {
      const entry = rec(identifier);
      return entry.type === "mpn" ? (name(entry.value) ?? []) : [];
    }),
  )?.slice(0, 16);
  return componentSchema.parse({
    kind: categorySchema.parse(upstreamCategories[category]),
    id: `opendb-${sourceId}`,
    name: name(metadata.name),
    manufacturer: name(metadata.manufacturer),
    model: name(metadata.model),
    modelNumbers,
    releaseYear: z.int().min(1970).max(2100).safeParse(metadata.releaseYear)
      .data,
    productUrl: productUrl(
      rec(parsed.general_product_information).manufacturer_url,
    ),
    source: {
      provider: manifest.provider,
      reference: sourceId,
      revision: manifest.revision,
      mode: "external",
      retrievedAt: manifest.retrievedAt,
      verifiedAt: z.iso
        .datetime({ offset: true })
        .safeParse(metadata.last_manually_spec_verified_at).data,
      license: manifest.license,
      url: `${manifest.repository}/blob/${manifest.revision}/${path}`,
    },
    ...hardwareSpecs(category, parsed),
  });
}
