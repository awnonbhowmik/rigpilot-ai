import { z } from "zod";
import {
  benchmarkProtocol,
  hardwareIdentity,
} from "@/schemas/benchmark-evidence";
import { benchmarkSchema } from "@/schemas/domain";
import { recordId } from "@/lib/tracking/model";
import { energyProfile, ownershipAssumptions } from "./energy";

const label = z.string().trim().min(1).max(160);
const notes = z.string().trim().max(1600).default("");
const optionalField = label.optional();
export const deviceTypes = z.enum([
  "desktop",
  "laptop",
  "workstation",
  "server",
  "nas",
  "custom",
]);
const identifiedPart = hardwareIdentity.extend({ catalogId: label.optional() });
export const systemProfile = z
  .strictObject({
    name: label,
    device: deviceTypes,
    manufacturer: optionalField,
    model: optionalField,
    cpu: identifiedPart.refine(({ kind }) => kind === "cpu").optional(),
    gpu: identifiedPart.refine(({ kind }) => kind === "gpu").optional(),
    ramGiB: z.number().positive().max(65536).optional(),
    storageGB: z.number().positive().max(1e8).optional(),
    os: z.enum(["linux", "windows", "macos", "other"]).optional(),
    osVersion: optionalField,
    powerConfiguration: optionalField,
    acquiredOn: z.iso.date().optional(),
    priorCents: z.int().nonnegative().max(1_000_000_000).optional(),
    notes,
    buildId: recordId.optional(),
    inventoryIds: z
      .array(recordId)
      .max(30)
      .default([])
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .refine(
    ({ device, cpu, gpu }) =>
      device !== "laptop" ||
      ![cpu, gpu].some(
        (part) => part?.platform === "desktop" || part?.catalogId,
      ),
    "Laptop profiles require mobile or unknown processor identities.",
  );

export const namedEnergy = z.object({ name: label, profile: energyProfile });
export const ownerScenario = z
  .object({
    name: label,
    baselineName: label,
    candidateName: label,
    candidateKey: z.string().min(1).max(4000).optional(),
    systemId: recordId.optional(),
    buildId: recordId.optional(),
    baselinePower: energyProfile,
    candidatePower: energyProfile,
    baseline: ownershipAssumptions,
    candidate: ownershipAssumptions,
  })
  .refine(
    ({ baseline, candidate }) => baseline.years === candidate.years,
    "Use a shared ownership period.",
  );

export const manualBenchmark = z
  .strictObject({
    systemId: recordId,
    device: z.enum(["cpu", "gpu", "system", "storage", "memory"]),
    suite: label,
    version: label,
    workload: label,
    unit: label,
    classification: z.enum(["owner-measured", "owner-estimate"]),
    protocol: benchmarkProtocol.refine(({ basis }) => basis === "controlled"),
    samples: z.array(z.number().positive().finite().max(1e12)).min(1).max(200),
    measuredAt: z.iso.datetime({ offset: true }),
    measuredWallWatts: z.number().positive().max(10000).optional(),
  })
  .refine(
    ({ classification, measuredWallWatts }) =>
      measuredWallWatts === undefined || classification === "owner-measured",
  );

const commandId = { id: recordId, expected: z.int().positive().optional() };
export const systemMutation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("save-system"), ...commandId, data: systemProfile }),
  z.object({ op: z.literal("save-energy"), ...commandId, data: namedEnergy }),
  z.object({
    op: z.literal("save-scenario"),
    ...commandId,
    data: ownerScenario,
  }),
  z.object({
    op: z.literal("save-benchmarks"),
    rows: z.array(manualBenchmark).min(1).max(24),
  }),
  z.object({
    op: z.literal("delete-system"),
    id: recordId,
    expected: z.int().positive(),
    confirm: z.literal(true),
  }),
]);
const saved = <T extends z.ZodType>(data: T) =>
  z.object({ id: recordId, data, revision: z.int().positive() });
export const privatePerformance = z.object({
  systems: z.array(saved(systemProfile)).max(50),
  energy: z.array(saved(namedEnergy)).max(50),
  scenarios: z.array(saved(ownerScenario)).max(50),
  measurements: z
    .array(
      z.object({ id: recordId, systemId: recordId, data: benchmarkSchema }),
    )
    .max(300),
});
export type PerformanceWorkspace = z.output<typeof privatePerformance>;
export type SystemProfile = z.output<typeof systemProfile>;
export type PerformanceMutation = z.input<typeof systemMutation>;
export type SystemMeasurement = z.output<typeof manualBenchmark>;
