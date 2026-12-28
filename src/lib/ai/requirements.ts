import { z } from "zod";
import { retailers } from "@/config/retailers";
import { centsSchema, workloadSchema } from "@/schemas/domain";
import {
  acquisitionTiming,
  objective,
  requirementImportance,
  requirementOrigin,
} from "@/schemas/planning";

const count = z.int().min(1).max(16);
const capacity = z.int().min(1).max(1_000_000);
const cents = centsSchema.positive();
const version = z.string().regex(/^\d{1,5}(?:\.\d{1,5}){0,5}$/);
const text = z.string().min(1).max(120);
const enabled = z.boolean();
const allowed = [...retailers.map(({ id }) => id), "micro-center"];
const retailerList = z.array(z.enum(allowed)).min(1).max(7);
const label = <T extends z.ZodType>(
  name: string,
  schema: T,
  unit?: string,
  localOnly = false,
) => ({ name, schema, unit, localOnly });
const axis = z.int().min(1).max(5000);

export const fields = {
  budget: label("Maximum budget", cents, "USD"),
  budgetFloor: label("Budget range lower bound", cents, "USD"),
  spending: label("Preferred spending", cents, "USD"),
  flexibility: label(
    "Authorized budget flexibility",
    centsSchema.max(100_000_000),
    "USD",
  ),
  exclusive: label("Strictly below maximum", enabled),
  tax: label("Budget includes tax", enabled),
  shippingBudget: label("Budget includes shipping", enabled),
  primary: label("Primary workload", workloadSchema),
  secondary: label(
    "Secondary workloads",
    z.array(workloadSchema).min(1).max(12),
  ),
  ram: label("RAM", capacity, "GiB"),
  storage: label("Storage", capacity, "GB"),
  vram: label("GPU VRAM", capacity, "GiB"),
  cores: label("CPU cores", z.int().min(1).max(128)),
  cpuVendor: label("CPU manufacturer", z.enum(["AMD", "Intel"])),
  platform: label(
    "Processor platform",
    z.enum(["AM4", "AM5", "LGA1700", "LGA1851"]),
  ),
  gpuVendor: label("GPU manufacturer", z.enum(["NVIDIA", "AMD", "Intel"])),
  ddr: label("Memory generation", z.enum(["DDR4", "DDR5"])),
  storageInterface: label("Storage interface", z.enum(["SATA", "NVMe", "SAS"])),
  cuda: label("CUDA capability", enabled),
  acceleration: label("GPU acceleration", enabled),
  family: label("Operating system", z.enum(["windows", "linux", "either"])),
  distribution: label(
    "Linux distribution",
    z.enum([
      "Ubuntu",
      "Debian",
      "Fedora",
      "Linux Mint",
      "Arch",
      "openSUSE",
      "RHEL",
      "Other",
    ]),
  ),
  otherDistribution: label(
    "Other distribution name",
    z
      .string()
      .trim()
      .regex(/^[a-zA-Z][a-zA-Z0-9 .-]{0,45}$/),
    undefined,
    true,
  ),
  osVersion: label("OS version", version),
  kernel: label("Kernel version", version),
  driver: label("Graphics driver", version),
  monitors: label("Regular monitors", count),
  penDisplays: label("Wacom One 14 displays", count),
  converter: label("Wacom Converter Kit available", enabled),
  connection: label(
    "Display connection",
    z.enum([
      "HDMI",
      "DP",
      "USB-C DP Alt Mode",
      "Thunderbolt video",
      "USB4 video",
    ]),
  ),
  resolution: label(
    "Display resolution",
    z.enum(["1920×1080", "2560×1440", "3840×2160", "5120×2880", "7680×4320"]),
  ),
  refresh: label("Display refresh", z.int().min(20).max(1000), "Hz"),
  case: label("Case form factor", z.enum(["ATX", "mATX", "Mini-ITX", "E-ATX"])),
  smaller: label("Allow smaller cases", enabled),
  volume: label("Maximum case volume", z.int().min(1).max(1000), "L"),
  width: label("Maximum case width", axis, "mm"),
  height: label("Maximum case height", axis, "mm"),
  depth: label("Maximum case depth", axis, "mm"),
  expansion: label("Additional PCIe x1 capacity", count),
  watts: label("Maximum sustained power", z.int().min(1).max(3000), "W"),
  cooling: label("Cooling method", z.enum(["air", "liquid"])),
  network: label(
    "Networking",
    z
      .array(z.enum(["ethernet", "wifi", "bluetooth", "thunderbolt", "usb4"]))
      .min(1)
      .max(5),
  ),
  usb: label("USB data ports", count),
  allow: label("Approved retailers", retailerList, undefined, true),
  exclude: label("Excluded retailers", retailerList, undefined, true),
  condition: label(
    "Component conditions",
    z
      .array(z.enum(["new", "used", "refurbished"]))
      .min(1)
      .max(3),
    undefined,
    true,
  ),
  free: label("Free home delivery", enabled, undefined, true),
  ship: label("Maximum shipping cost", centsSchema, "USD", true),
  marketplace: label("Allow marketplace sellers", enabled, undefined, true),
  zip: label("Delivery ZIP", z.string().regex(/^\d{5}$/), undefined, true),
  memberships: label(
    "Shipping memberships",
    z
      .array(z.enum(["Amazon Prime", "Walmart+", "My Best Buy Plus"]))
      .min(1)
      .max(3),
    undefined,
    true,
  ),
  timing: label("Purchase timing", acquisitionTiming, undefined, true),
  owned: label(
    "Owned part identifiers",
    z
      .array(z.string().regex(/^[\w.-]{1,120}$/))
      .min(1)
      .max(30),
    undefined,
    true,
  ),
  objective: label("Workload priorities", z.array(objective).min(1).max(10)),
} as const;
export type Field = keyof typeof fields;
export const fieldKeys = z.enum(Object.keys(fields) as [Field, ...Field[]]);
const value = z.union([
  z.string().max(120),
  z.number(),
  z.boolean(),
  z.array(text).max(30),
]);
const candidate = z.strictObject({
  field: fieldKeys,
  value,
  importance: requirementImportance,
  phrase: z.string().min(1).max(240),
});
export const issueCodes = z.enum([
  "budget",
  "currency",
  "peripheral",
  "operating-system",
  "display-mode",
  "delivery",
  "quantity",
  "workload",
]);
export const schemaVersion = "rigpilot-requirements-1" as const;
export const providerWireSchema = z.strictObject({
  version: z.literal(schemaVersion),
  requirements: z.array(candidate).max(35),
  uncertainties: z.array(issueCodes).max(8),
  assumptions: z.array(candidate).max(8),
});
export const providerOutputSchema = providerWireSchema.superRefine(
  (result, context) => {
    for (const group of ["requirements", "assumptions"] as const) {
      result[group].forEach((row, index) => {
        const field = fields[row.field];
        if (field.localOnly || !field.schema.safeParse(row.value).success)
          context.addIssue({
            code: "custom",
            path: [group, index, "value"],
            message: "Unsupported structured requirement",
          });
      });
    }
  },
);
export const rowSchema = candidate
  .extend({ origin: requirementOrigin, phrase: z.string().max(240).optional() })
  .superRefine((row, ctx) => {
    if (!fields[row.field].schema.safeParse(row.value).success)
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: "Enter a supported value for this requirement.",
      });
  });
export type RequirementRow = z.infer<typeof rowSchema>;
export type RequirementValue = RequirementRow["value"];
export type Issue = {
  code: z.infer<typeof issueCodes> | "conflict";
  field?: Field;
  message: string;
};
export const requestText = z.string().trim().min(3).max(1500);
export const providerName = z.enum(["deterministic", "ollama", "gemini"]);
export const remoteProvider = z.enum(["ollama", "gemini"]);
export type Mode = z.infer<typeof providerName>;
export const providerInputSchema = z.strictObject({
  provider: remoteProvider,
  request: requestText,
  consent: z.boolean().optional(),
});
export const workstationExample =
  "Build an economical Ubuntu workstation under $800 for Java development, Python coding, web browsing, multitasking, and occasional CUDA processing. I want four monitors plus a Wacom One 14, preferably 64 GB RAM, a compact Micro-ATX case, and low electricity consumption. Use new components with free home delivery and exclude Micro Center.";

export const issueMessages: Record<z.infer<typeof issueCodes>, string> = {
  budget: "What is your maximum PC budget in USD?",
  currency:
    "Enter a USD ceiling. The parser does not convert another currency.",
  peripheral: "Which exact pen display model do you have?",
  "operating-system":
    "Review the requested operating systems and any Windows-only software.",
  "display-mode": "Confirm the display count, resolution and refresh rate.",
  delivery: "Confirm whether paid shipping is acceptable.",
  quantity: "Review the requested quantity or capacity.",
  workload: "Choose the primary workload for this PC.",
};
