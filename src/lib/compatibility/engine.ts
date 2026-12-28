import type {
  BuildRequirements,
  CompatibilityResult,
  Component,
} from "@/types/domain";

export interface CompatibilityEngine {
  evaluate(
    parts: readonly Component[],
    requirements: BuildRequirements,
  ): CompatibilityResult;
}
