import type { Benchmark } from "@/types/domain";

const secondsPerUnit: Readonly<Record<string, number>> = {
  s: 1,
  seconds: 1,
  ms: 0.001,
  milliseconds: 0.001,
  min: 60,
  minutes: 60,
};

export function benchmarkBasis(record: Benchmark) {
  const meta = record.evidence;
  if (
    !meta ||
    meta.classification === "owner-estimate" ||
    meta.classification === "demonstration" ||
    meta.identity.platform === "unknown" ||
    (meta.identity.platform === "mobile" &&
      meta.identity.kind === "gpu" &&
      !meta.identity.powerLimitWatts) ||
    (meta.identity.kind === "gpu" &&
      meta.protocol.basis === "controlled" &&
      !meta.protocol.driver)
  )
    return;
  if (meta.classification === "community" && meta.distribution.count < 3)
    return;
  const protocol = meta.protocol;
  return JSON.stringify([
    record.suite,
    record.version,
    record.workload,
    record.unit.toLowerCase(),
    meta.identity.kind,
    protocol.test,
    protocol.backend,
    protocol.configuration,
    protocol.os,
    protocol.osVersion,
    protocol.architecture,
    protocol.driver ?? null,
    protocol.direction,
    protocol.basis,
  ]);
}

export function benchmarkLabel(record: Benchmark) {
  const p = record.evidence?.protocol;
  return p
    ? `${record.suite} ${record.version} · ${p.test} · ${p.backend} · ${p.os} ${p.osVersion}`
    : `${record.suite} ${record.version}`;
}

export function improvement(baseline: Benchmark, candidate: Benchmark) {
  const basis = benchmarkBasis(baseline);
  if (
    !basis ||
    basis !== benchmarkBasis(candidate) ||
    !Number.isFinite(baseline.score) ||
    !Number.isFinite(candidate.score) ||
    baseline.score <= 0 ||
    candidate.score <= 0
  )
    return undefined;
  if (baseline.evidence?.protocol.direction === "min")
    return {
      kind: secondsPerUnit[baseline.unit.toLowerCase()]
        ? ("time-reduction" as const)
        : ("metric-reduction" as const),
      percentage: (1 - candidate.score / baseline.score) * 100,
      factor: baseline.score / candidate.score,
    };
  return {
    kind: "throughput-change" as const,
    percentage: (candidate.score / baseline.score - 1) * 100,
    factor: candidate.score / baseline.score,
  };
}

export function ratePerDollar(
  record: Benchmark,
  cents: number | null | undefined,
) {
  if (
    !benchmarkBasis(record) ||
    !cents ||
    !Number.isSafeInteger(cents) ||
    cents <= 0 ||
    !Number.isFinite(record.score) ||
    record.score <= 0
  )
    return undefined;
  if (record.evidence?.protocol.direction === "max")
    return record.score / (cents / 100);
  const seconds = secondsPerUnit[record.unit.toLowerCase()];
  if (seconds) return 1 / (record.score * seconds) / (cents / 100);
  return undefined;
}

export function gainPerDollar(
  baseline: Benchmark,
  candidate: Benchmark,
  cents?: number | null,
) {
  const result = improvement(baseline, candidate);
  return result && cents && Number.isSafeInteger(cents) && cents > 0
    ? result.percentage / (cents / 100)
    : undefined;
}

export function measuredEfficiency(record: Benchmark) {
  const wall = record.evidence?.scopeWatts;
  if (
    record.evidence?.classification !== "owner-measured" ||
    !wall ||
    wall.workload !== record.evidence.protocol.test ||
    !benchmarkBasis(record) ||
    !Number.isFinite(wall.watts) ||
    wall.watts <= 0 ||
    record.evidence.protocol.direction !== "max"
  )
    return undefined;
  return record.score / wall.watts;
}
