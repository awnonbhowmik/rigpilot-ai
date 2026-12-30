import { z } from "zod";
import { draftSchema } from "@/features/catalog/model/draft";
import { requirementImportance } from "@/schemas/planning";
import { buildRequirementsSchema } from "@/schemas/domain";
import { evidenceRecordSchema, connection, controllerKind } from "./evidence";
import { accessoryPlan } from "@/lib/hardware/accessories";
import { purchasePlans } from "@/schemas/purchasing";

const text = z.string().trim().min(1).max(120);
const amount = z.int().min(1).max(1_000_000);
const count = z.int().min(1).max(16);
const importance = requirementImportance.default("required");
const target = z.object({ value: amount, importance });
export const osSchema = z.object({
  family: z.enum(["windows", "linux", "either"]),
  distribution: text.optional(),
  version: text.optional(),
  kernel: text.optional(),
  driver: text.optional(),
  architecture: z.enum(["x86-64", "arm64"]).optional(),
  firmware: text.optional(),
  deviceDrivers: z
    .record(text, text)
    .refine((items) => Object.keys(items).length <= 24)
    .optional(),
  deviceFirmware: z
    .record(text, text)
    .refine((items) => Object.keys(items).length <= 24)
    .optional(),
});
export const modeSchema = z.object({
  width: amount,
  height: amount,
  hz: amount,
});
const display = z.object({
  name: text.optional(),
  quantity: count.default(1),
  connections: z.array(connection).min(1).max(6).optional(),
  mode: modeSchema.optional(),
  importance,
});
const peripheral = z.object({
  deviceId: text,
  quantity: count.default(1),
  importance,
});
const expansion = z.object({
  name: text,
  quantity: count.default(1),
  lanes: z.int().min(1).max(32),
  minElectricalLanes: z.int().min(1).max(32).optional(),
  generation: z.int().min(1).max(8).optional(),
  bifurcation: text.optional(),
  importance,
});
const adapter = z.object({ id: text, quantity: count.default(1) });
export const optionsSchema = z
  .object({
    os: osSchema.optional(),
    bios: text.optional(),
    boardRevision: text.optional(),
    productRevisions: z
      .record(text, text)
      .refine((items) => Object.keys(items).length <= 30)
      .optional(),
    displays: z.array(display).max(16).optional(),
    peripherals: z.array(peripheral).max(8).optional(),
    adapters: z.array(adapter).max(8).optional(),
    accessories: accessoryPlan.optional(),
    purchasePlans: purchasePlans.optional(),
    expansion: z.array(expansion).max(12).optional(),
    networking: z
      .array(z.object({ kind: controllerKind, importance }))
      .max(9)
      .optional(),
    bootDriveId: text.optional(),
    radiatorPosition: text.optional(),
    fanSizeMm: amount.optional(),
    fanCount: count.optional(),
    ramGiB: target.optional(),
    storageGB: target.optional(),
    vramGiB: target.optional(),
    maxCaseVolumeLitres: target.optional(),
    maxCaseDimensionsMm: z
      .object({
        width: target.optional(),
        height: target.optional(),
        depth: target.optional(),
      })
      .optional(),
    caseFormFactor: z
      .object({
        value: z.enum(["ATX", "mATX", "Mini-ITX", "E-ATX"]),
        orSmaller: z.boolean(),
        importance,
      })
      .optional(),
    minCpuCores: target.optional(),
    minUsbDataPorts: target.optional(),
    maxEstimatedWatts: target.optional(),
    cuda: z
      .object({
        toolkit: text.optional(),
        compute: z.number().nonnegative().optional(),
        importance,
      })
      .optional(),
    powerAssumptions: z
      .object({
        auxiliaryWatts: z.number().min(0).max(500),
        peakAllowanceWatts: z.number().min(0).max(1000).optional(),
      })
      .optional(),
  })
  .refine(
    (value) =>
      [value.displays, value.peripherals, value.expansion].every(
        (items) =>
          (items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0) <= 16,
      ),
    "Each requirement group is limited to 16 devices.",
  );
export const settingsSchema = z.object({
  options: optionsSchema.default({}),
  requirements: buildRequirementsSchema.optional(),
  userEvidence: z
    .array(evidenceRecordSchema.omit({ status: true, reviewedAt: true }))
    .max(32)
    .default([]),
});
export const contextSchema = settingsSchema.extend({
  draft: draftSchema,
  evidenceVersion: text.optional(),
});
export type CompatibilitySettings = z.infer<typeof settingsSchema>;
export type CompatibilityContext = z.input<typeof contextSchema>;
export type ValidatedContext = z.output<typeof contextSchema>;
export type Importance = z.infer<typeof importance>;
