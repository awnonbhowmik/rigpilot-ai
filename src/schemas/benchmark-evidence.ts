import { z } from "zod";

const key = z.string().trim().min(1).max(160);
const positive = z.number().positive().finite().max(1e12);
export const benchmarkClass = z.enum([
  "official",
  "community",
  "reviewed",
  "owner-measured",
  "owner-estimate",
  "demonstration",
]);
export const hardwareIdentity = z.object({
  key,
  kind: z.enum(["cpu", "gpu", "system", "storage", "memory"]),
  manufacturer: key,
  model: key,
  platform: z.enum(["desktop", "mobile", "server", "integrated", "unknown"]),
  family: key.optional(),
  partNumber: key.optional(),
  revision: key.optional(),
  vramGiB: z.number().positive().max(256).optional(),
  powerLimitWatts: z.number().positive().max(2000).optional(),
  scope: z.enum(["exact-model", "processor-family", "owner-described"]),
});
export const benchmarkProtocol = z.object({
  test: key,
  backend: key,
  configuration: key,
  os: z.enum(["linux", "windows", "macos", "other"]),
  osVersion: key,
  architecture: key,
  driver: key.optional(),
  direction: z.enum(["max", "min"]),
  basis: z.enum(["community-cohort", "controlled"]),
});
export const distribution = z
  .object({
    count: z.int().min(1).max(1_000_000),
    min: positive,
    q1: positive,
    median: positive,
    q3: positive,
    max: positive,
    mean: positive,
    standardDeviation: z.number().nonnegative().finite().max(1e12),
  })
  .refine(
    ({ min, q1, median, q3, max, mean }) =>
      min <= q1 &&
      q1 <= median &&
      median <= q3 &&
      q3 <= max &&
      mean >= min &&
      mean <= max,
  );
export const measurement = z
  .object({
    id: key,
    classification: benchmarkClass,
    identity: hardwareIdentity,
    protocol: benchmarkProtocol,
    distribution,
    firstTestAt: z.iso.datetime({ offset: true }),
    lastTestAt: z.iso.datetime({ offset: true }),
    dataRevision: key,
    scopeWatts: z
      .object({
        watts: positive.max(10000),
        scope: z.literal("system-ac"),
        workload: key,
      })
      .optional(),
  })
  .refine(
    ({ firstTestAt, lastTestAt }) =>
      Date.parse(firstTestAt) <= Date.parse(lastTestAt),
  );
