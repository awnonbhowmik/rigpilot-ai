import { compatibilityEngine } from "@/features/compatibility/model/engine";
import type { CompatibilityContext } from "@/features/compatibility/model/context";
import { reviewedRecordsFor } from "@/lib/hardware/status";
import { reviewOffer } from "@/features/optimizer/model/costing";
import {
  benchmarkLabel,
  improvement,
} from "@/features/performance/model/comparison";
import type { RetailerResult } from "@/schemas/retailer";
import type { Benchmark, Component, UserPreferences } from "@/types/domain";

export const alternativeCriteria = {
  evidence: "Better documented fit",
  cheaper: "Lower checked price",
  performance: "Higher measured performance",
  power: "Lower component power rating",
  size: "Smaller physical size",
  reuse: "Reuse existing hardware",
  displays: "More supported displays",
} as const;
export type AlternativeCriterion = keyof typeof alternativeCriteria;

function power(part: Component) {
  return part.kind === "cpu"
    ? part.thermalDesignWatts
    : part.kind === "gpu"
      ? part.boardPowerWatts
      : undefined;
}
function size(part: Component) {
  if (part.kind === "gpu") return part.lengthMm;
  if (part.kind === "case") {
    const { lengthMm, widthMm, heightMm } = part.dimensions ?? {};
    if (lengthMm && widthMm && heightMm)
      return (lengthMm * widthMm * heightMm) / 1_000_000;
  }
}
function displays(part: Component) {
  const limits = new Set(
    reviewedRecordsFor(part.id).flatMap(({ facts }) =>
      facts.activeDisplays === undefined ? [] : [facts.activeDisplays],
    ),
  );
  return limits.size === 1 ? [...limits][0] : undefined;
}

export function reviewAlternatives({
  context,
  selected,
  candidates,
  offers,
  prefs,
  owned,
  records,
  criterion,
  now,
}: {
  context: CompatibilityContext;
  selected: Component;
  candidates: readonly Component[];
  offers: readonly RetailerResult[];
  prefs: UserPreferences;
  owned: ReadonlyMap<string, number>;
  records: readonly Benchmark[];
  criterion: AlternativeCriterion;
  now: number;
}) {
  const entry = context.draft.find(({ part }) => part.id === selected.id);
  if (!entry || entry.locked) return [];
  const qty = entry.quantity;
  const partPrice = (part: Component) => {
    const offer = offers.find(({ componentId }) => componentId === part.id);
    if (!offer) return;
    const result = reviewOffer(
      {
        offer,
        availableQuantity: offer.checkedQuantity,
        confirmedMatch: false,
      },
      prefs,
      now,
      qty,
    );
    if (
      (result.status === "eligible" || result.status === "user-entered") &&
      result.shipping !== null
    )
      return {
        amount: (offer.priceCents + result.shipping) * qty,
        condition: offer.condition,
      };
  };
  const basePrice = partPrice(selected);
  const original = compatibilityEngine.evaluateCandidate(
    context,
    selected,
    selected.id,
  );
  const gaps = (findings: typeof original.findings) =>
    findings.filter(({ blocksCompletion }) => blocksCompletion).length;
  const baseGaps = gaps(original.findings);
  const related = (part: Component) =>
    records.filter(({ componentId }) => componentId === part.id);
  const baseRecords = related(selected);
  const candidateList = candidates
    .filter(
      (part) =>
        part.kind === selected.kind &&
        !context.draft.some((row) => row.part.id === part.id),
    )
    .map((part) => {
      const price = partPrice(part);
      const priceDelta =
        basePrice && price && basePrice.condition === price.condition
          ? price.amount - basePrice.amount
          : undefined;
      const comparable = related(part).flatMap((record) =>
        baseRecords.flatMap((baseline) => {
          const delta = improvement(baseline, record);
          return delta ? [{ ...delta, label: benchmarkLabel(record) }] : [];
        }),
      )[0];
      const smaller = size(part),
        bigger = size(selected);
      const watts = power(part),
        priorWatts = power(selected);
      const count = displays(part),
        priorCount = displays(selected);
      const use = owned.get(part.id) ?? 0;
      const values = {
        cheaper: priceDelta === undefined ? undefined : -priceDelta,
        performance: comparable?.percentage,
        power:
          watts !== undefined && priorWatts !== undefined
            ? priorWatts - watts
            : undefined,
        size:
          smaller !== undefined && bigger !== undefined
            ? bigger - smaller
            : undefined,
        displays:
          count !== undefined && priorCount !== undefined
            ? count - priorCount
            : undefined,
        reuse: use,
        evidence: 1,
      };
      return {
        part,
        priceDelta,
        comparable,
        use,
        watts,
        smaller,
        count,
        score: values[criterion],
      };
    })
    .filter((row) => row.score !== undefined && row.score > 0)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 20);
  return candidateList
    .flatMap((row) => {
      const fit = compatibilityEngine.evaluateCandidate(
        context,
        row.part,
        selected.id,
      );
      const candidateGaps = gaps(fit.findings);
      if (
        fit.status === "incompatible" ||
        (criterion === "evidence" && candidateGaps >= baseGaps)
      )
        return [];
      return [{ ...row, fit, candidateGaps }];
    })
    .sort((a, b) =>
      criterion === "evidence" ? a.candidateGaps - b.candidateGaps : 0,
    )
    .slice(0, 4);
}
