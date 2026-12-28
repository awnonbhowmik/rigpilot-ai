import type { Draft } from "@/lib/catalog/draft";
import type { CompatibilityReport } from "@/lib/compatibility/result";
import { normalizeObjectives, objective } from "@/schemas/planning";
import type { Benchmark } from "@/types/domain";
import type { OptimizationContext } from "./context";
import { compareText } from "./costing";
import type { Metric, OptimizedBuild } from "./result";

type Key = (typeof objective.options)[number];
type Weighted = Pick<
  OptimizedBuild,
  | "metrics"
  | "supportedWeights"
  | "comparableObjectives"
  | "unavailableObjectives"
  | "normalizedScore"
  | "pareto"
>;
export type Evaluated = Omit<
  OptimizedBuild,
  keyof Omit<Weighted, "metrics"> | "profile" | "label" | "explanation"
>;

function numeric(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function assessMetrics(
  draft: Draft,
  compatibility: CompatibilityReport,
  budget: OptimizedBuild["budget"],
) {
  const kits = draft.filter(({ part }) => part.kind === "memory");
  const drives = draft.filter(({ part }) => part.kind === "storage");
  const cpu = draft.find(({ part }) => part.kind === "cpu")?.part;
  const gpu = draft.find(({ part }) => part.kind === "gpu")?.part;
  const board = draft.find(({ part }) => part.kind === "motherboard")?.part;
  const chassis = draft.find(({ part }) => part.kind === "case")?.part;
  const ramGiB =
    kits.length &&
    kits.every(
      ({ part }) => part.kind === "memory" && part.capacityGiB !== undefined,
    )
      ? kits.reduce(
          (sum, { part, quantity }) =>
            sum +
            (part.kind === "memory" ? (part.capacityGiB ?? 0) : 0) * quantity,
          0,
        )
      : undefined;
  const storageGB =
    drives.length &&
    drives.every(
      ({ part }) => part.kind === "storage" && part.capacityGB !== undefined,
    )
      ? drives.reduce(
          (sum, { part, quantity }) =>
            sum +
            (part.kind === "storage" ? (part.capacityGB ?? 0) : 0) * quantity,
          0,
        )
      : undefined;
  const slots = board?.kind === "motherboard" ? board.memorySlots : undefined;
  const modules =
    kits.length &&
    kits.every(
      ({ part }) => part.kind === "memory" && part.moduleCount !== undefined,
    )
      ? kits.reduce(
          (sum, { part, quantity }) =>
            sum +
            (part.kind === "memory" ? (part.moduleCount ?? 0) : 0) * quantity,
          0,
        )
      : undefined;
  const spareDimms =
    slots !== undefined && modules !== undefined
      ? Math.max(0, slots - modules)
      : undefined;
  const dims = chassis?.kind === "case" ? chassis.dimensions : undefined;
  const caseLitres =
    dims?.heightMm && dims.lengthMm && dims.widthMm
      ? (dims.heightMm * dims.lengthMm * dims.widthMm) / 1_000_000
      : undefined;
  const display = compatibility.checks.find(
    ({ rule }) => rule === "display-topology",
  );
  const displays = numeric(display?.specs.simultaneous);
  const documentedDisplays =
    display?.status === "verified" ? displays : undefined;
  const powerCapacity = compatibility.checks.find(
    ({ rule }) => rule === "psu-capacity",
  );
  // Phase 4 only clears this rule when component sustained loads are documented.
  const watts =
    powerCapacity?.status === "verified"
      ? numeric(powerCapacity.specs.documentedSustainedWatts)
      : undefined;
  const estimatedWatts =
    watts ??
    numeric(
      compatibility.checks.find(({ rule }) => rule === "psu-peak")?.specs
        .estimatedSustainedWatts,
    );
  const metrics: OptimizedBuild["metrics"] = {};
  function add(
    key: Key,
    value: number | undefined,
    unit: string,
    direction: Metric["direction"],
    basis: string,
  ) {
    if (value !== undefined) metrics[key] = { value, unit, direction, basis };
  }
  add("ram", ramGiB, "GiB", "max", "Recorded RAM kit capacity");
  add("storage", storageGB, "GB", "max", "Recorded drive capacity");
  add(
    "upgrade",
    spareDimms,
    "slots",
    "max",
    "Unoccupied documented DIMM slots",
  );
  add("compact", caseLitres, "L", "min", "Recorded external case dimensions");
  add("energy", watts, "W", "min", "Recorded sustained system load envelope");
  if (budget.status === "verified" || budget.status === "estimated")
    add(
      "cost",
      budget.budgetAmountCents ?? undefined,
      "USD cents",
      "min",
      budget.status === "verified"
        ? "Documented incremental budget amount"
        : "Estimated incremental budget amount",
    );
  return {
    metrics,
    facts: {
      ramGiB,
      storageGB,
      spareDimms,
      caseLitres,
      displays,
      documentedDisplays,
      estimatedWatts,
      vramGiB: gpu?.kind === "gpu" ? gpu.memoryGiB : undefined,
      cpuCores: cpu?.kind === "cpu" ? cpu.cores : undefined,
    },
  };
}

function benchmarkAxes(
  candidates: Evaluated[],
  kind: "cpu" | "gpu",
  records: readonly Benchmark[],
  context: OptimizationContext,
) {
  const now = Date.parse(context.evaluatedAt);
  const ids = candidates.map(
    (candidate) =>
      candidate.draft.find(({ part }) => part.kind === kind)?.part.id,
  );
  if (!ids.length || ids.some((id) => !id)) return;
  const group = new Map<string, Map<string, Benchmark>>();
  for (const bench of records) {
    if (
      !ids.includes(bench.componentId) ||
      bench.workload !== context.requirements.workload ||
      bench.source.mode !== "external" ||
      !bench.source.verifiedAt ||
      Date.parse(bench.source.retrievedAt) > now ||
      Date.parse(bench.source.verifiedAt) > now ||
      (bench.source.expiresAt && Date.parse(bench.source.expiresAt) <= now) ||
      !/^(score|points|fps|samples\/s|ops\/s)$/i.test(bench.unit)
    )
      continue;
    // Only documented higher-is-better benchmark units are supported in this phase.
    const key = JSON.stringify([
      bench.suite,
      bench.version,
      bench.workload,
      bench.unit,
    ]);
    const prior = group.get(key) ?? new Map<string, Benchmark>();
    const existing = prior.get(bench.componentId);
    if (
      !existing ||
      compareText(bench.source.retrievedAt, existing.source.retrievedAt) > 0 ||
      (bench.source.retrievedAt === existing.source.retrievedAt &&
        compareText(bench.source.reference, existing.source.reference) < 0)
    )
      prior.set(bench.componentId, bench);
    group.set(key, prior);
  }
  const match = [...group.entries()]
    .sort(([a], [b]) => compareText(a, b))
    .find(([, values]) => ids.every((id) => id && values.has(id)))?.[1];
  if (!match) return;
  for (let i = 0; i < candidates.length; i++) {
    const item = match.get(ids[i] ?? "");
    if (item)
      candidates[i].metrics[kind] = {
        value: item.score,
        unit: item.unit,
        direction: "max",
        basis: `${item.suite} ${item.version} · ${item.workload}`,
      };
  }
}

export function dominates(
  left: Partial<Record<Key, Metric>>,
  right: Partial<Record<Key, Metric>>,
  axes: readonly Key[],
) {
  let better = false;
  for (const axis of axes) {
    const l = left[axis];
    const r = right[axis];
    if (
      !l ||
      !r ||
      l.unit !== r.unit ||
      l.basis !== r.basis ||
      l.direction !== r.direction
    )
      return false;
    const difference = (l.value - r.value) * (l.direction === "max" ? 1 : -1);
    if (difference < 0) return false;
    if (difference > 0) better = true;
  }
  return better;
}

export function scoreCohort(
  input: Evaluated[],
  context: OptimizationContext,
): (Evaluated & Weighted)[] {
  const candidates = input.map((item) => ({
    ...item,
    metrics: { ...item.metrics },
  }));
  if (!candidates.length) return [];
  benchmarkAxes(candidates, "cpu", context.benchmarks, context);
  benchmarkAxes(candidates, "gpu", context.benchmarks, context);
  const axes = objective.options.filter((key) => {
    const first = candidates[0].metrics[key];
    return (
      first &&
      candidates.every(
        ({ metrics }) =>
          metrics[key]?.basis === first.basis &&
          metrics[key]?.unit === first.unit &&
          metrics[key]?.direction === first.direction,
      )
    );
  });
  const requested = normalizeObjectives(
    context.objectives ?? context.requirements.planning?.objectives ?? {},
  );
  const supportedWeights = Object.fromEntries(
    axes.flatMap((key) => (requested[key] ? [[key, requested[key]]] : [])),
  );
  const ranges = new Map(
    axes.map((key) => {
      const values = candidates.map(({ metrics }) => metrics[key]!.value);
      return [key, { min: Math.min(...values), max: Math.max(...values) }];
    }),
  );
  const unavailableObjectives = objective.options.filter(
    (key) => !axes.includes(key),
  );
  return candidates.map((candidate, i) => {
    const score = axes.reduce((sum, key) => {
      const weight = requested[key] ?? 0;
      if (!weight) return sum;
      const range = ranges.get(key)!;
      const metric = candidate.metrics[key]!;
      if (range.min === range.max) return sum + weight;
      const fraction = (metric.value - range.min) / (range.max - range.min);
      return (
        sum + weight * (metric.direction === "max" ? fraction : 1 - fraction)
      );
    }, 0);
    return {
      ...candidate,
      normalizedScore: Object.keys(supportedWeights).length
        ? Number(score.toFixed(6))
        : null,
      supportedWeights,
      comparableObjectives: axes,
      unavailableObjectives,
      pareto: axes.length
        ? !candidates.some(
            (other, j) =>
              i !== j && dominates(other.metrics, candidate.metrics, axes),
          )
        : null,
    };
  });
}

const known = (n: number | undefined | null) => n ?? Number.POSITIVE_INFINITY;
const high = (n: number | undefined | null) => n ?? Number.NEGATIVE_INFINITY;
const costOrder = (
  a: ReturnType<typeof scoreCohort>[number],
  b: ReturnType<typeof scoreCohort>[number],
) => {
  const first = a.metrics.cost?.value;
  const second = b.metrics.cost?.value;
  if (first !== undefined && second !== undefined) return first - second;
  return Number(first === undefined) - Number(second === undefined);
};
const met = ({ preferences }: Pick<OptimizedBuild, "preferences">) =>
  preferences.filter(({ status }) => status === "met").length;
const stable = (
  a: ReturnType<typeof scoreCohort>[number],
  b: ReturnType<typeof scoreCohort>[number],
) =>
  a.unresolved.length - b.unresolved.length ||
  met(b) - met(a) ||
  compareText(a.key, b.key);

export function recommend(
  candidates: Evaluated[],
  context: OptimizationContext,
): OptimizedBuild[] {
  const verified = scoreCohort(
    candidates.filter(({ eligibility }) => eligibility === "verified"),
    context,
  );
  const provisional = scoreCohort(
    candidates.filter(({ eligibility }) => eligibility === "provisional"),
    context,
  );
  type Scored = (typeof verified)[number];
  const selected = new Set<string>();
  // Select priorities within each comparable eligibility cohort. Reserve a slot for provisional alternatives only when fewer verified builds exist.
  const result: OptimizedBuild[] = [];
  for (const cohort of [verified, provisional]) {
    const perform = cohort.some(({ comparableObjectives }) =>
      comparableObjectives.some((key) => key === "cpu" || key === "gpu"),
    );
    const profiles = [
      {
        profile: "economical" as const,
        label: "Economical",
        compare: (a: Scored, b: Scored) => costOrder(a, b) || stable(a, b),
        why: "Prioritizes the lowest supported incremental cost.",
      },
      {
        profile: "balanced" as const,
        label: "Balanced",
        compare: (a: Scored, b: Scored) =>
          high(b.normalizedScore) - high(a.normalizedScore) ||
          met(b) - met(a) ||
          Number(b.pareto === true) - Number(a.pareto === true) ||
          costOrder(a, b) ||
          stable(a, b),
        why: "Prioritizes available weighted objectives and satisfied preferences.",
      },
      {
        profile: "maximum-performance" as const,
        label: perform ? "Performance evidence" : "Capacity focused",
        compare: (a: Scored, b: Scored) => {
          if (perform) {
            // Keep CPU and GPU units separate. Use confirmed weights to order available benchmark dimensions.
            const weights =
              context.objectives ?? context.requirements.planning?.objectives;
            const order =
              (weights?.gpu ?? 0) > (weights?.cpu ?? 0)
                ? (["gpu", "cpu"] as const)
                : (["cpu", "gpu"] as const);
            for (const key of order) {
              if (
                !a.comparableObjectives.includes(key) ||
                !b.comparableObjectives.includes(key)
              )
                continue;
              const delta =
                high(b.metrics[key]?.value) - high(a.metrics[key]?.value);
              if (delta) return delta;
            }
          }
          return (
            high(b.facts.ramGiB) - high(a.facts.ramGiB) ||
            high(b.facts.storageGB) - high(a.facts.storageGB) ||
            known(a.facts.caseLitres) - known(b.facts.caseLitres) ||
            stable(a, b)
          );
        },
        why: perform
          ? "Prioritizes comparable benchmark evidence from the confirmed workload."
          : "Prioritizes recorded RAM and storage. These capacities are planning metrics.",
      },
    ];
    for (const profile of profiles) {
      if (result.length === 3) break;
      const available = cohort.filter(({ key }) => !selected.has(key));
      const withCost =
        profile.profile === "economical"
          ? available.filter((item) => item.metrics.cost)
          : [];
      const frontier = available.filter(({ pareto }) => pareto === true);
      const pool = withCost.length
        ? withCost
        : frontier.length
          ? frontier
          : available;
      const best = pool.sort(profile.compare)[0];
      if (!best) continue;
      selected.add(best.key);
      const priced = profile.profile !== "economical" || !!best.metrics.cost;
      result.push({
        ...best,
        profile: profile.profile,
        label: priced ? profile.label : "Cost pending",
        explanation:
          (priced
            ? profile.why
            : "Current pricing is incomplete. Review the parts and collect eligible quotes.") +
          (best.eligibility === "provisional"
            ? " Mandatory evidence or budget confirmation remains open."
            : ""),
      });
    }
  }
  return result;
}
