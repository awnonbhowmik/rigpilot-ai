import { benchmarkBasis } from "@/features/performance/model/comparison";
import type { Benchmark } from "@/types/domain";
import type { OptimizationContext } from "./context";
import { compareText } from "./costing";

export function eligibleBenchmarks(context: OptimizationContext) {
  const now = Date.parse(context.evaluatedAt);
  const workload = context.benchmarkWorkload ?? context.requirements.workload;
  const os = context.options.os;
  return context.benchmarks.filter((record) => {
    if (
      !benchmarkBasis(record) ||
      record.workload !== workload ||
      Date.parse(record.source.retrievedAt) > now ||
      Date.parse(record.evidence!.lastTestAt) > now ||
      (record.source.expiresAt && Date.parse(record.source.expiresAt) <= now)
    )
      return false;
    const protocol = record.evidence!.protocol;
    const family = os?.family ?? context.requirements.operatingSystem;
    if (family !== "either" && family !== protocol.os) return false;
    if (
      os?.distribution &&
      !protocol.osVersion
        .toLowerCase()
        .startsWith(os.distribution.toLowerCase() + " ") &&
      protocol.osVersion.toLowerCase() !== os.distribution.toLowerCase()
    )
      return false;
    if (
      os?.version &&
      !protocol.osVersion.endsWith(" " + os.version) &&
      protocol.osVersion !== os.version
    )
      return false;
    return (
      (protocol.basis === "community-cohort" &&
        record.source.mode === "external") ||
      (protocol.basis === "controlled" &&
        ((record.evidence?.classification === "owner-measured" &&
          record.source.mode === "user") ||
          (record.source.mode === "external" &&
            !!record.source.verifiedAt &&
            Date.parse(record.source.verifiedAt) <= now)))
    );
  });
}

export function comparableBenchmarks(
  records: Benchmark[],
  ids: Set<string>,
  kind: "cpu" | "gpu",
) {
  const groups = new Map<string, Map<string, Benchmark>>();
  for (const row of records) {
    if (!ids.has(row.componentId) || row.evidence?.identity.kind !== kind)
      continue;
    const key = benchmarkBasis(row);
    if (!key) continue;
    const items = groups.get(key) ?? new Map<string, Benchmark>();
    const current = items.get(row.componentId);
    if (
      !current ||
      (row.evidence?.distribution.count ?? 0) >
        (current.evidence?.distribution.count ?? 0) ||
      (row.evidence?.distribution.count ===
        current.evidence?.distribution.count &&
        compareText(row.source.reference, current.source.reference) < 0)
    )
      items.set(row.componentId, row);
    groups.set(key, items);
  }
  const unique = (items: Map<string, Benchmark>) =>
    new Set([...items.values()].map((item) => item.evidence?.identity.key))
      .size;
  return (
    [...groups.entries()].sort(
      ([ka, a], [kb, b]) =>
        unique(b) - unique(a) || b.size - a.size || compareText(ka, kb),
    )[0]?.[1] ?? new Map<string, Benchmark>()
  );
}

export function benchmarkPriorities(context: OptimizationContext) {
  const records = eligibleBenchmarks(context);
  const ids = new Set([
    ...context.components.map(({ id }) => id),
    ...context.draft.map(({ part }) => part.id),
  ]);
  const ranks = new Map<string, number>();
  for (const kind of ["cpu", "gpu"] as const) {
    const cohort = comparableBenchmarks(records, ids, kind);
    if (
      new Set([...cohort.values()].map((item) => item.evidence?.identity.key))
        .size < 2
    )
      continue;
    const scores = [...cohort.values()].map((item) =>
      item.evidence?.protocol.direction === "min" ? -item.score : item.score,
    );
    const min = Math.min(...scores),
      max = Math.max(...scores);
    for (const [id, item] of cohort) {
      const value =
        item.evidence?.protocol.direction === "min" ? -item.score : item.score;
      ranks.set(
        id,
        max === min ? 0.5 : 0.25 + (0.75 * (value - min)) / (max - min),
      );
    }
  }
  return ranks;
}
