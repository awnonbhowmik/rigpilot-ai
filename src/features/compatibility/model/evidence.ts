import { z } from "zod";
import raw from "../../../../data/compatibility/v1.json";
import supplemental from "../../../../data/compatibility/manufacturer-v1.json";

const text = z.string().trim().min(1).max(120);
const list = z.array(text).max(32);
const n = z.number().nonnegative().max(1_000_000);
const size = z.int().min(0).max(32);
const numberList = z.array(n).max(32);
const unique = <T extends { id: string }>(rows: T[]) =>
  new Set(rows.map(({ id }) => id)).size === rows.length;
export const connection = z.enum([
  "HDMI",
  "DP",
  "USB-C DP Alt Mode",
  "Thunderbolt video",
  "USB4 video",
]);
export const controllerKind = z.enum([
  "graphics",
  "integrated-graphics",
  "ethernet",
  "wifi",
  "bluetooth",
  "audio",
  "storage",
  "usb",
  "thunderbolt",
  "usb4",
]);
const storagePort = z.object({
  id: text,
  protocols: z
    .array(z.enum(["SATA", "NVMe", "SAS"]))
    .min(1)
    .max(3),
  mount: z.enum(["M.2", "cabled"]),
  lengthsMm: numberList.optional(),
  keys: list.optional(),
  boot: z.boolean().optional(),
  cpuIds: list.optional(),
  unavailableCpuGenerations: list.optional(),
  disables: list.optional(),
  shareGroup: text.optional(),
});
const expansionSlot = z.object({
  id: text,
  physicalLanes: size,
  electricalLanes: size.optional(),
  generation: size.optional(),
  position: size.optional(),
  connectedTo: z.enum(["cpu", "chipset"]).optional(),
  shareGroup: text.optional(),
  disables: list.optional(),
  cpuIds: list.optional(),
  bifurcation: list.optional(),
});
const modes = z.array(z.object({ width: n, height: n, hz: n })).max(32);
const output = z.object({
  id: text,
  connection,
  modes: modes.optional(),
  usbData: z.boolean().optional(),
  watts: n.optional(),
  shareGroup: text.optional(),
});
const connectors = z.partialRecord(
  z.enum([
    "ATX24",
    "EPS8",
    "EPS4",
    "PCIe8",
    "PCIe6",
    "12VHPWR",
    "12V-2x6",
    "SATA",
  ]),
  size,
);
const osSupport = z.object({
  family: z.enum(["linux", "windows"]),
  distribution: text.optional(),
  versions: list.optional(),
  minKernel: text.optional(),
  minDriver: text.optional(),
  firmware: text.optional(),
  state: z.enum(["native", "driver", "firmware", "unsupported"]),
  limits: text.optional(),
});
const radiator = z.object({
  position: text,
  sizesMm: numberList,
  maxGpuLengthMm: n.optional(),
  maxStackMm: n.optional(),
});
export const factsSchema = z.strictObject({
  cpuSupport: z
    .object({
      supported: z.boolean(),
      chipset: text.optional(),
      generation: text.optional(),
      minBios: text.optional(),
      biosOrder: list.optional(),
      allFirmware: z.literal(true).optional(),
    })
    .refine(({ minBios, allFirmware }) => !minBios || !allFirmware)
    .optional(),
  firmwareOrder: list.optional(),
  flashback: z.boolean().optional(),
  cpuGeneration: text.optional(),
  cpuArchitecture: z.enum(["x86-64", "arm64"]).optional(),
  platformFirmware: z
    .object({
      uefi: z.boolean().optional(),
      secureBootCapable: z.boolean().optional(),
      tpmVersion: n.optional(),
    })
    .optional(),
  stockCooler: z
    .object({ id: text, socket: text, heightMm: n.optional() })
    .nullable()
    .optional(),
  memoryFormFactors: list.optional(),
  ecc: z.boolean().optional(),
  registered: z.boolean().optional(),
  memoryMaxGiB: n.optional(),
  memoryVoltages: numberList.optional(),
  memoryProfiles: list.optional(),
  jedecMtps: n.optional(),
  memoryLimits: z
    .array(z.object({ maxModules: size, mtps: n }))
    .max(8)
    .optional(),
  channels: size.optional(),
  dimmHeightMm: n.optional(),
  gpuPcie: z.object({ lanes: size, generation: size.optional() }).optional(),
  gpuDimensions: z.object({ lengthMm: n, heightMm: n, widthMm: n }).optional(),
  gpuClearanceMm: n.optional(),
  coolerClearanceMm: n.optional(),
  psuClearanceMm: n.optional(),
  gpuMaxHeightMm: n.optional(),
  gpuMaxWidthMm: n.optional(),
  storagePorts: z.array(storagePort).max(32).refine(unique).optional(),
  storageKey: text.optional(),
  storageLengthMm: n.optional(),
  bays: z.object({ twoPointFive: size, threePointFive: size }).optional(),
  expansionSlots: z.array(expansionSlot).max(16).refine(unique).optional(),
  shareLimits: z
    .array(z.object({ id: text, limit: size }))
    .max(16)
    .refine(unique)
    .optional(),
  rearExpansionSlots: size.optional(),
  sustainedWatts: n.optional(),
  peakWatts: n.optional(),
  peripheralBusPowerWatts: n.optional(),
  peripheralScreen: z.object({ width: n, height: n, hz: n }).optional(),
  psuRecommendationWatts: n.optional(),
  connectors: connectors.optional(),
  powerCableNotes: text.optional(),
  casePsuWithCageMm: n.optional(),
  radiators: z.array(radiator).max(12).optional(),
  radiatorStackMm: n.optional(),
  fanMounts: z
    .array(z.object({ sizeMm: n, quantity: size }))
    .max(12)
    .optional(),
  fanPositions: z
    .array(z.object({ id: text, sizesMm: numberList }))
    .max(12)
    .refine(unique)
    .optional(),
  maxRamHeightMm: n.optional(),
  coolerRamClearanceMm: n.optional(),
  boardClearance: z.boolean().optional(),
  mountingKit: z.enum(["included", "required", "unavailable"]).optional(),
  cpuCoolingSupported: z.boolean().optional(),
  frontUsbHeaders: list.optional(),
  usbHeaders: list.optional(),
  osSupport: z.array(osSupport).max(24).optional(),
  sharedStorageExpansion: z
    .array(
      z.object({
        storage: text,
        slot: text,
        concurrentLanes: size.optional(),
        mutuallyExclusive: z.boolean().optional(),
      }),
    )
    .max(16)
    .optional(),
  controllers: z
    .array(z.object({ kind: controllerKind, model: text }))
    .max(24)
    .optional(),
  cudaToolkits: list.optional(),
  cuda: z
    .object({
      compute: n,
      toolkits: list.optional(),
      drivers: z
        .array(
          z.object({
            toolkit: text,
            family: z.enum(["linux", "windows"]),
            minDriver: text,
          }),
        )
        .max(24)
        .optional(),
    })
    .optional(),
  outputs: z.array(output).max(24).refine(unique).optional(),
  activeDisplays: size.optional(),
  hybridDisplays: z
    .object({
      minBios: text.optional(),
      biosOrder: list.optional(),
      operatingSystems: list,
    })
    .optional(),
  usbDataPorts: size.optional(),
  adapter: z
    .object({
      from: connection,
      to: connection,
      modes: modes.optional(),
      usbData: z.boolean().optional(),
      watts: n.optional(),
    })
    .optional(),
  peripheral: z
    .object({
      name: text,
      display: z.boolean(),
      modes: z
        .array(
          z.object({
            connection: connection.optional(),
            usbData: z.enum(["same-port", "separate", "none"]),
            watts: n.optional(),
            externalPower: z.boolean(),
            accessory: text.optional(),
          }),
        )
        .min(1)
        .max(8),
      screen: z.object({ width: n, height: n, hz: n }).optional(),
    })
    .optional(),
});
export const evidenceRecordSchema = z.strictObject({
  id: text,
  subjectId: text,
  relatedId: text.optional(),
  productRevision: text.optional(),
  manufacturer: text,
  model: text.optional(),
  partNumber: text.optional(),
  url: z
    .url({ protocol: /^https$/, hostname: z.regexes.domain })
    .refine((value) => {
      const url = new URL(value);
      return !url.username && !url.password;
    })
    .optional(),
  retrievedAt: z.iso.datetime({ offset: true }),
  reviewedAt: z.iso.datetime({ offset: true }).optional(),
  license: text,
  status: z.enum(["reviewed", "fixture", "user"]),
  firmwareOrDriver: text.optional(),
  facts: factsSchema,
});
export const evidenceSchema = evidenceRecordSchema.refine(
  (item) => item.status !== "reviewed" || !!(item.url && item.reviewedAt),
  "Reviewed evidence requires a source URL and review date.",
);
export type Evidence = z.infer<typeof evidenceSchema>;
export type Facts = z.infer<typeof factsSchema>;
export const evidenceBundleSchema = z.object({
  version: text,
  records: z.array(evidenceSchema).max(512).refine(unique),
});
export type EvidenceBundle = z.infer<typeof evidenceBundleSchema>;
export const manufacturerEvidence = evidenceBundleSchema
  .extend({
    records: z
      .array(
        evidenceSchema.refine(
          (record) =>
            record.status === "reviewed" &&
            !!record.model &&
            !!record.reviewedAt &&
            Date.parse(record.reviewedAt) >= Date.parse(record.retrievedAt),
          "Manufacturer evidence requires a model and a review at or after retrieval.",
        ),
      )
      .max(256)
      .refine(unique),
  })
  .parse(supplemental);
export const bundledEvidence = evidenceBundleSchema.parse({
  version: manufacturerEvidence.version,
  records: [...raw.records, ...manufacturerEvidence.records],
});
