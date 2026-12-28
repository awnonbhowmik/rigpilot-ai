import { z } from "zod";
import { compatibilityResultSchema, sourceSchema } from "@/schemas/domain";
import { evidenceSchema } from "./evidence";

export const categories = {
  processor: "Processor and motherboard",
  firmware: "Firmware",
  memory: "Memory",
  graphics: "Graphics",
  storage: "Storage",
  expansion: "Expansion",
  power: "Power",
  enclosure: "Physical fit",
  cooling: "Cooling",
  os: "Operating system",
  displays: "Displays and peripherals",
  requirements: "User requirements",
} as const;
export type Category = keyof typeof categories;

const checkSchema = compatibilityResultSchema.shape.checks.element.extend({
  status: z.enum([
    "verified",
    "incompatible",
    "warning",
    "insufficient-information",
    "not-applicable",
  ]),
  version: z.int().positive(),
  title: z.string(),
  category: z.enum(categoriesKeys()),
  affected: z.array(z.string()),
  specs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  severity: z.enum(["error", "warning", "info"]),
  nature: z.enum(["fact", "estimate", "preference"]),
  sources: z.array(sourceSchema),
  evidence: z.array(evidenceSchema),
  missing: z.array(z.string()),
  resolution: z.string(),
  mandatory: z.boolean(),
  blocksCompletion: z.boolean(),
});

function categoriesKeys() {
  return Object.keys(categories) as Category[];
}

export const detailedResultSchema = compatibilityResultSchema.extend({
  checks: z.array(checkSchema),
  evidenceVersion: z.string(),
  complete: z.boolean(),
  hardConstraints: z.enum(["pass", "conflict", "unresolved"]),
  counts: z.object({
    verified: z.int(),
    incompatible: z.int(),
    warning: z.int(),
    "insufficient-information": z.int(),
    "not-applicable": z.int(),
  }),
});
export type CompatibilityReport = z.infer<typeof detailedResultSchema>;
export type Finding = z.infer<typeof checkSchema>;
