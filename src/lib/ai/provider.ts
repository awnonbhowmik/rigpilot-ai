import { z } from "zod";
import { buildRequirementsSchema } from "@/schemas/domain";
import type {
  BuildConfiguration,
  BuildRequirements,
  CompatibilityResult,
  CostEstimate,
} from "@/types/domain";

export const interpretationSchema = buildRequirementsSchema.pick({
  workload: true,
  operatingSystem: true,
  minimums: true,
  notes: true,
});
export const explanationSchema = z.object({
  explanation: z.string().trim().min(1).max(2000),
});

export interface AiProvider {
  readonly id: string;
  // Parse provider JSON at the call site before trusting any field.
  interpret(prompt: string, signal?: AbortSignal): Promise<unknown>;
  explain(
    facts: {
      build: BuildConfiguration;
      compatibility: CompatibilityResult;
      cost: CostEstimate;
    },
    signal?: AbortSignal,
  ): Promise<unknown>;
}

export type InterpretedRequirements = z.infer<typeof interpretationSchema>;
export type BuildExplanation = z.infer<typeof explanationSchema>;
export type RequirementsInput = Pick<
  BuildRequirements,
  "budgetCents" | "notes" | "preferences"
>;
