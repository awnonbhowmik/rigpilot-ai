import type {
  Benchmark,
  BuildRequirements,
  Component,
  OptimizationResult,
  RetailerOffer,
} from "@/types/domain";

export interface OptimizationEngine {
  optimize(input: {
    requirements: BuildRequirements;
    components: readonly Component[];
    benchmarks: readonly Benchmark[];
    offers: readonly RetailerOffer[];
  }): OptimizationResult;
}
