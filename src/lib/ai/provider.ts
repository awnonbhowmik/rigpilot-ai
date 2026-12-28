import { z } from "zod";
import type {
  BuildConfiguration,
  BuildRequirements,
  CompatibilityResult,
  CostEstimate,
} from "@/types/domain";

export { providerOutputSchema as interpretationSchema } from "./requirements";
export const explanationSchema = z.object({
  explanation: z.string().trim().min(1).max(2000),
});

export interface AiProvider {
  readonly id: string;
  // Adapters return untrusted JSON. The interpreter validates it before returning suggestions.
  interpret(request: string, signal?: AbortSignal): Promise<unknown>;
  explain?(
    facts: {
      build: BuildConfiguration;
      compatibility: CompatibilityResult;
      cost: CostEstimate;
    },
    signal?: AbortSignal,
  ): Promise<unknown>;
}
export type InterpretedRequirements = z.infer<
  typeof import("./requirements").providerOutputSchema
>;
export type BuildExplanation = z.infer<typeof explanationSchema>;
export type RequirementsInput = Pick<
  BuildRequirements,
  "budgetCents" | "notes" | "preferences"
>;
