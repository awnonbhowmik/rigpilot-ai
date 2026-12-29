import { z } from "zod";
import { workloadSchema } from "@/schemas/domain";
import raw from "../../../data/hardware/cohorts-v1.json";

export const hardwareCohorts = z
  .array(
    z.strictObject({
      id: z.string().regex(/^[a-z0-9-]+$/),
      name: z.string().min(1).max(80),
      workload: workloadSchema,
      socket: z.string().min(1).max(20),
      notes: z.string().min(1).max(260),
      parts: z
        .array(z.string().regex(/^opendb-[0-9a-f-]{36}$/))
        .min(7)
        .max(16)
        .refine((ids) => new Set(ids).size === ids.length),
    }),
  )
  .max(12)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length)
  .parse(raw);
