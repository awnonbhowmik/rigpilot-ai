import { compatibilityEngine, type CandidateResult } from "./engine";
import type { CompatibilityContext } from "./context";
import type { Component } from "@/types/domain";

export const compatibilityFilters = {
  all: "All components",
  "no-conflict": "No known conflicts",
  verified: "Verified for applicable checks",
  "needs-evidence": "Components requiring additional evidence",
  incompatible: "Incompatible components",
} as const;
export type CompatibilityFilter = keyof typeof compatibilityFilters;

export function matchesCompatibility(
  candidate: CandidateResult | undefined,
  filter: CompatibilityFilter,
) {
  return (
    filter === "all" ||
    (candidate !== undefined &&
      (filter === "no-conflict"
        ? candidate.status !== "incompatible"
        : candidate.status === filter))
  );
}

export function replacements(
  context: CompatibilityContext,
  selected: Component,
  catalog: readonly Component[],
) {
  if (
    context.draft.some(({ part, locked }) => part.id === selected.id && locked)
  )
    return [];
  return catalog
    .filter(
      (part) =>
        part.kind === selected.kind &&
        part.id !== selected.id &&
        !context.draft.some((entry) => entry.part.id === part.id),
    )
    .slice(0, 12)
    .map((part) => ({
      part,
      candidate: compatibilityEngine.evaluateCandidate(
        context,
        part,
        selected.id,
      ),
    }))
    .filter(({ candidate }) => candidate.status !== "incompatible")
    .sort(
      (a, b) =>
        Number(b.candidate.status === "verified") -
        Number(a.candidate.status === "verified"),
    )
    .slice(0, 2);
}
