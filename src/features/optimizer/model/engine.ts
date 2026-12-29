import { draftSchema, type Draft } from "@/features/catalog/model/draft";
import {
  createCompatibilityEngine,
  type CompatibilityEngine,
} from "@/features/compatibility/model/engine";
import type { CompatibilityContext } from "@/features/compatibility/model/context";
import type {
  CompatibilityReport,
  Finding,
} from "@/features/compatibility/model/result";
import {
  candidatePools,
  draftKey,
  fixedDraft,
  knownConflict,
  optionsFor,
  planPreferences,
  planningChecks,
  sequence,
} from "./candidates";
import { budgetBounds, buildCosts, compareText, overBudget } from "./costing";
import { getAccessory, plannedAccessories } from "@/lib/hardware/accessories";
import {
  optimizationContextSchema,
  resolvedOptions,
  type OptimizationContext,
  type OptimizationInput,
} from "./context";
import { benchmarkPriorities, eligibleBenchmarks } from "./performance";
import {
  estimateEnergy,
  ownershipCost,
} from "@/features/performance/model/energy";
import { assessMetrics, recommend, type Evaluated } from "./objectives";
import {
  detailedOptimizationSchema,
  type DetailedOptimization,
  type SearchLimit,
} from "./result";

export type Progress = {
  category: string;
  considered: number;
  checked: number;
  completed: number;
};
type RunControls = { now?: () => number; progress?: (event: Progress) => void };
export interface OptimizationEngine {
  optimize(
    input: OptimizationInput,
    controls?: RunControls,
  ): DetailedOptimization;
}
type State = {
  draft: Draft;
  key: string;
  floor: number;
  coverage: number;
  evidence: number;
  preference: number;
  benchmark: number;
};

const safePartial = new Set([
  "cpu-socket",
  "cpu-support",
  "bios-version",
  "memory-generation",
  "cpu-memory-generation",
  "memory-slots",
  "memory-capacity",
  "memory-format",
  "motherboard-case",
  "gpu-clearance",
  "gpu-cross-section",
  "cooler-mount",
  "air-cooler-fit",
  "radiator-fit",
  "cpu-core-minimum",
  "vram-minimum",
  "ram-minimum",
  "storage-minimum",
  "case-volume",
  "requested-case-format",
  "case-maximum-width",
  "case-maximum-height",
  "case-maximum-depth",
]);

export function scopedCompatibility(
  context: Pick<
    OptimizationContext,
    "options" | "requirements" | "draft" | "userEvidence" | "evidenceVersion"
  >,
  draft: Draft,
): CompatibilityContext {
  const currentBoard = context.draft.find(
    ({ part }) => part.kind === "motherboard",
  )?.part.id;
  const selectedBoard = draft.find(({ part }) => part.kind === "motherboard")
    ?.part.id;
  return {
    requirements: context.requirements,
    userEvidence: context.userEvidence,
    evidenceVersion: context.evidenceVersion,
    draft,
    options:
      currentBoard && currentBoard === selectedBoard
        ? context.options
        : {
            ...context.options,
            bios: undefined,
            boardRevision: undefined,
          },
  };
}

export function fullOptimizerReport(
  engine: CompatibilityEngine,
  input: Parameters<typeof scopedCompatibility>[0],
  draft: Draft,
) {
  const context = scopedCompatibility(input, draft);
  const options = context.options ?? {};
  const requested =
    input.requirements.minimums?.monitors ||
    options.displays?.length ||
    options.peripherals?.length ||
    options.accessories?.some(({ id }) => {
      const kind = getAccessory(id)?.kind;
      return kind === "monitor" || kind === "pen-display";
    });
  return engine.evaluate({
    ...context,
    // A desktop still needs an evidenced video route when the user gives no display count.
    options: requested
      ? options
      : {
          ...options,
          displays: [
            { name: "Desktop display", quantity: 1, importance: "required" },
          ],
        },
  });
}

function hash(key: string) {
  let value = 2166136261;
  for (let index = 0; index < key.length; index++)
    value = Math.imul(value ^ key.charCodeAt(index), 16777619);
  return (value >>> 0).toString(16).padStart(8, "0");
}

function compareState(a: State, b: State) {
  return (
    b.preference - a.preference ||
    b.benchmark - a.benchmark ||
    b.evidence - a.evidence ||
    b.coverage - a.coverage ||
    (a.coverage && b.coverage ? a.floor - b.floor : 0) ||
    compareText(a.key, b.key)
  );
}

function selectBeam(states: State[], size: number) {
  const groups = new Map<string, State[]>();
  for (const state of states.sort(compareState)) {
    const cpu = state.draft.find((item) => item.part.kind === "cpu")?.part;
    const board = state.draft.find(
      (item) => item.part.kind === "motherboard",
    )?.part;
    const gpu = state.draft.find((item) => item.part.kind === "gpu")?.part;
    const key = [
      cpu?.kind === "cpu" ? cpu.socket : "",
      board?.id ?? cpu?.id ?? "",
      gpu?.id ?? "",
    ].join("|");
    const group = groups.get(key) ?? [];
    group.push(state);
    groups.set(key, group);
  }
  const result: State[] = [];
  const covered = [...groups.values()].flatMap((group) => {
    const rows = group.filter(({ benchmark }) => benchmark > 0);
    return rows.length ? [rows] : [];
  });
  const unmeasured = [...groups.values()].flatMap((group) => {
    const rows = group.filter(({ benchmark }) => benchmark === 0);
    return rows.length ? [rows] : [];
  });
  function* roundRobin(lanes: State[][]) {
    for (let rank = 0; lanes.some((lane) => lane.length > rank); rank++)
      for (const lane of lanes) if (lane[rank]) yield lane[rank];
  }
  const knownStates = roundRobin(covered);
  const otherStates = roundRobin(unmeasured);
  while (result.length < size) {
    const before = result.length;
    for (let i = 0; i < 3 && result.length < size; i++) {
      const next = knownStates.next();
      if (next.done) break;
      result.push(next.value);
    }
    if (result.length < size) {
      const next = otherStates.next();
      if (!next.done) result.push(next.value);
    }
    if (result.length === before) break;
  }
  return result;
}

function accessoryNotes(
  compatibility: CompatibilityReport,
  context: OptimizationContext,
) {
  const reports = compatibility.checks.filter(({ rule }) =>
    ["cooler-mount", "display-topology", "peripheral-data"].includes(rule),
  );
  return [
    ...plannedAccessories(context.options).map(
      ({ part, quantity, owned }) =>
        `${part.name} · ${quantity} required or selected · ${quantity - owned} to purchase.`,
    ),
    ...(context.options.adapters ?? [])
      .filter(({ id }) => !getAccessory(id))
      .map(
        ({ id, quantity }) =>
          `Declared available adapter: ${quantity} × ${id}.`,
      ),
    ...reports
      .filter(({ blocksCompletion }) => blocksCompletion)
      .flatMap(({ missing, title }) =>
        missing.map((item) => `${title}: ${item}`),
      ),
  ];
}

export function createOptimizationEngine(
  engine = createCompatibilityEngine(),
): OptimizationEngine {
  return {
    optimize(input, controls = {}) {
      const normalized = optimizationContextSchema.parse(input);
      const context = {
        ...normalized,
        options: resolvedOptions(normalized),
        evidenceVersion: normalized.evidenceVersion ?? engine.evidenceVersion,
      };
      if (context.evidenceVersion !== engine.evidenceVersion)
        throw new RangeError(
          "The requested optimizer evidence version is unavailable.",
        );
      const now = controls.now ?? (() => performance.now());
      const started = now();
      const caps = context.limits;
      const reasons = new Map<
        string,
        { code: string; description: string; count: number }
      >();
      const limits = new Set<SearchLimit>();
      const diagnostics: DetailedOptimization["diagnostics"] = {
        pool: {},
        considered: 0,
        checked: 0,
        pruned: 0,
        completed: 0,
        verified: 0,
        provisional: 0,
        elapsedMs: 0,
        limits: [],
        status: "not-found-within-limits",
        reasons: [],
        suggestions: [],
        budgetLowerBoundCents: 0,
      };
      function reject(code: string, description: string) {
        diagnostics.pruned++;
        const item = reasons.get(code);
        if (item) item.count++;
        else
          reasons.set(code, {
            code,
            description: description.slice(0, 600),
            count: 1,
          });
      }
      function outOfTime() {
        if (now() - started < caps.milliseconds) return false;
        limits.add("time");
        return true;
      }
      const costs = buildCosts(context);
      const bounds = budgetBounds(context);
      const fixed = fixedDraft(context);
      const priorities = benchmarkPriorities(context);
      const partsInSearch = new Set([
        ...context.components.map(({ id }) => id),
        ...context.draft.map(({ part }) => part.id),
        ...context.owned.map(({ part }) => part.id),
      ]);
      const measured = eligibleBenchmarks(context).filter(({ componentId }) =>
        partsInSearch.has(componentId),
      );
      const benchmarkParts = new Set(
        measured.map(({ componentId }) => componentId),
      );
      const catalog = candidatePools(context, costs, reject, priorities);
      diagnostics.pool = catalog.total;
      if (catalog.truncated) limits.add("catalog");
      const fixedConflict = fixed.entries.find(({ part }) =>
        knownConflict(context, part),
      );
      const planOwned = (
        context.requirements.planning?.ownedComponentIds ?? []
      ).filter((id) => !context.owned.some(({ part }) => id === part.id));
      const complete: Evaluated[] = [];
      let states: State[] = [
        {
          draft: [],
          key: "",
          floor: 0,
          coverage: 0,
          evidence: 0,
          preference: 0,
          benchmark: 0,
        },
      ];
      if (fixed.missing.length) {
        reject(
          "locked-missing",
          `Use the Manual Builder to restore the locked part snapshots: ${fixed.missing.join(", ")}.`,
        );
        states = [];
      }
      if (!draftSchema.safeParse(fixed.entries).success) {
        reject(
          "fixed-quantity",
          "The combined owned and locked selections exceed a supported category quantity.",
        );
        states = [];
      }
      if (fixedConflict) {
        reject(
          "locked-conflict",
          `Fixed ${fixedConflict.part.name} conflicts with ${knownConflict(context, fixedConflict.part)?.label.toLowerCase()}.`,
        );
        states = [];
      }
      if (planOwned.length) {
        reject(
          "owned-quantity",
          "Confirm available quantities for the owned components declared in the build brief.",
        );
        states = [];
      }
      // Bounds include unavoidable locked purchases and minimum item prices for remaining core groups.
      const core = new Set([
        "cpu",
        "motherboard",
        "memory",
        "storage",
        "case",
        "psu",
      ]);
      function suffixFloor(index: number) {
        return sequence.slice(index + 1).reduce((sum, kind) => {
          const locked = fixed.entries.filter(({ part }) => part.kind === kind);
          if (locked.length)
            return (
              sum +
              locked.reduce(
                (total, { part, quantity }) =>
                  total + costs.partFloor(part.id, quantity),
                0,
              )
            );
          const parts = catalog.parts[kind];
          if (!core.has(kind) || !parts.length) return sum;
          return (
            sum + Math.min(...parts.map((part) => costs.partFloor(part.id, 1)))
          );
        }, 0);
      }
      diagnostics.budgetLowerBoundCents = suffixFloor(-1);

      function addCompleted(state: State) {
        diagnostics.completed++;
        diagnostics.checked++;
        const compatibility = fullOptimizerReport(engine, context, state.draft);
        const conflict = compatibility.checks.find(
          (check) => check.status === "incompatible",
        );
        if (conflict) {
          const lockedPart = fixed.entries.find(({ part }) =>
            conflict.affected.includes(part.id),
          );
          reject(
            conflict.rule,
            lockedPart
              ? `${lockedPart.locked ? "Locked" : "Owned"} ${lockedPart.part.name}: ${conflict.summary}`
              : conflict.summary,
          );
          return;
        }
        const priced = costs.budget(state.draft);
        if (priced.budget.status === "violation") {
          reject(
            "budget",
            priced.budget.reasons.find((reason) =>
              /ceiling|spending range/i.test(reason),
            ) ?? "The selected purchasing plan violates the budget.",
          );
          return;
        }
        const plans = state.draft.flatMap(({ part }) =>
          planningChecks(context, part),
        );
        const hasGpu = state.draft.some(({ part }) => part.kind === "gpu");
        if (
          !hasGpu &&
          context.requirements.planning?.priorities?.gpuVendor === "required" &&
          context.requirements.planning.gpuVendor
        ) {
          reject(
            "graphics-vendor",
            "A dedicated graphics card from the required manufacturer is missing.",
          );
          return;
        }
        if (
          !hasGpu &&
          state.draft.some(
            ({ part }) =>
              part.kind === "cpu" && part.integratedGraphics === false,
          )
        ) {
          reject(
            "graphics-source",
            "The selected processor lacks integrated graphics and needs a graphics card.",
          );
          return;
        }
        const plan = context.requirements.planning;
        const requiredAcceleration =
          plan?.gpuAcceleration === true &&
          plan.priorities?.acceleration === "required";
        const documentedAcceleration = compatibility.checks.some(
          ({ rule, status }) => rule === "cuda-device" && status === "verified",
        );
        const requiredAirCooling =
          plan?.cooling === "air" && plan.priorities?.cooling === "required";
        const mandatory = compatibility.checks.filter(
          ({ blocksCompletion }) => blocksCompletion,
        );
        const unresolved = [
          ...(requiredAcceleration && !documentedAcceleration
            ? [
                "Confirm a documented GPU acceleration path for the requested software.",
              ]
            : []),
          ...(requiredAirCooling &&
          !state.draft.some(({ part }) => part.kind === "cooling")
            ? [
                "Confirm the included cooler meets the requested air-cooling requirement.",
              ]
            : []),
          ...mandatory.map(({ title, summary }) => `${title}: ${summary}`),
          ...plans
            .filter(
              ({ priority, value }) =>
                priority === "required" && value === undefined,
            )
            .map(({ label }) => `${label} lacks documented evidence.`),
        ];
        const illustrated =
          state.draft.some(
            ({ part }) => part.source.mode === "demonstration",
          ) ||
          priced.purchases.some(
            ({ offer }) => offer?.source.mode === "demonstration",
          );
        const verified =
          compatibility.hardConstraints === "pass" &&
          !unresolved.length &&
          priced.budget.status === "verified" &&
          !illustrated;
        diagnostics[verified ? "verified" : "provisional"]++;
        const facts = assessMetrics(state.draft, compatibility, priced.budget);
        const preferences = planPreferences(plans);
        const preferenceRules = new Set([
          "ram-minimum",
          "storage-minimum",
          "requested-case-format",
          "vram-minimum",
        ]);
        for (const finding of compatibility.checks) {
          if (
            finding.mandatory ||
            finding.status === "not-applicable" ||
            !preferenceRules.has(finding.rule)
          )
            continue;
          const setting =
            finding.rule === "ram-minimum"
              ? context.options.ramGiB
              : finding.rule === "storage-minimum"
                ? context.options.storageGB
                : finding.rule === "vram-minimum"
                  ? context.options.vramGiB
                  : context.options.caseFormFactor;
          preferences.push({
            label: finding.title,
            priority:
              setting?.importance === "optional" ? "optional" : "preferred",
            status: /conflicts|exceeds/.test(finding.summary)
              ? "unmet"
              : finding.status === "verified"
                ? "met"
                : "unresolved",
          });
        }
        if (context.requirements.planning?.spendingTargetCents !== undefined)
          preferences.push({
            label: "Preferred spending target",
            priority: "preferred",
            status:
              priced.budget.budgetAmountCents === null ||
              priced.budget.status === "unresolved"
                ? "unresolved"
                : priced.budget.budgetAmountCents <=
                    context.requirements.planning.spendingTargetCents
                  ? "met"
                  : "unmet",
          });
        const plannedCost = context.ownershipInputs.find(
          ({ key }) => key === state.key,
        );
        let ownershipProjection: Evaluated["ownershipProjection"];
        if (plannedCost) {
          const energy = estimateEnergy(plannedCost.energy);
          const basis = JSON.stringify({
            activeDays: plannedCost.energy.activeDays,
            yearDays: plannedCost.energy.yearDays,
            modes: plannedCost.energy.modes
              .map(({ mode, activeHours, inactiveHours }) => [
                mode,
                activeHours,
                inactiveHours,
              ])
              .sort(),
            scope: energy.includesAccessories ? "workstation" : "system",
          });
          if (
            energy.annualKwh &&
            energy.unmodeledActiveHours === 0 &&
            (plannedCost.energy.activeDays === plannedCost.energy.yearDays ||
              energy.unmodeledInactiveHours === 0)
          ) {
            facts.metrics.energy = {
              value: energy.annualKwh.high,
              unit: "kWh/year",
              direction: "min",
              basis: "Owner scenario annual upper estimate",
              cohortKey: basis,
            };
            const cost = ownershipCost(plannedCost.costs, energy);
            if (energy.monthlyCostCents)
              ownershipProjection = {
                monthlyElectricity: energy.monthlyCostCents,
                forwardCost: cost.forward,
                years: plannedCost.costs.years,
              };
            if (cost.forward)
              facts.metrics.ownership = {
                value: cost.forward.high,
                unit: "USD cents",
                direction: "min",
                basis: `Owner scenario ${plannedCost.costs.years} years at ${plannedCost.energy.rateCentsPerKwh} cents/kWh`,
                cohortKey: basis,
              };
          }
        }
        complete.push({
          ...priced,
          ...facts,
          key: state.key,
          draft: state.draft,
          build: {
            id: `optimizer-${hash(state.key)}`,
            name: state.draft[0]?.part.name.slice(0, 155) ?? "Generated build",
            requirements: context.requirements,
            updatedAt: context.evaluatedAt,
            parts: state.draft.map(({ part, locked, quantity }) => ({
              componentId: part.id,
              locked,
              quantity,
              offerId: priced.purchases.find(
                ({ componentId }) => componentId === part.id,
              )?.offer?.id,
            })),
          },
          compatibility,
          preferences,
          eligibility: verified ? "verified" : "provisional",
          illustrative: illustrated,
          accessories: accessoryNotes(compatibility, context),
          reuseUnits: priced.purchases.reduce(
            (sum, item) => sum + item.owned,
            0,
          ),
          ownershipProjection,
          unresolved: [...new Set([...unresolved, ...priced.budget.reasons])],
        });
      }

      for (const [index, kind] of sequence.entries()) {
        if (!states.length || outOfTime()) break;
        const suffix = suffixFloor(index);
        const finalStage = index === sequence.length - 1;
        const layers = states.map((state) => {
          const choices = optionsFor(
            context,
            kind,
            catalog.parts[kind],
            state.draft,
            fixed.entries,
          );
          if (choices.truncated) limits.add("combinations");
          return { state, choices: choices.options };
        });
        if (!layers.some(({ choices }) => choices.length)) {
          reject(
            `missing-${kind}`,
            `There is no available ${kind} candidate for this build.`,
          );
          break;
        }
        const visited = new Set<string>();
        const next: State[] = [];
        const allowance = Math.max(
          1,
          Math.floor(
            (caps.iterations - diagnostics.considered) /
              (sequence.length - index),
          ),
        );
        const stopAt = diagnostics.considered + allowance;
        const height = Math.max(...layers.map(({ choices }) => choices.length));
        explore: for (
          let choiceIndex = 0;
          choiceIndex < height;
          choiceIndex++
        ) {
          for (const { state, choices } of layers) {
            const group = choices[choiceIndex];
            if (!group) continue;
            if (outOfTime()) break explore;
            if (
              diagnostics.considered >= stopAt ||
              diagnostics.considered >= caps.iterations
            ) {
              limits.add("iterations");
              break explore;
            }
            if (diagnostics.completed >= caps.completed) {
              limits.add("completed");
              break explore;
            }
            diagnostics.considered++;
            const draft = [...state.draft, ...group];
            const key = draftKey(draft);
            if (visited.has(key)) continue;
            visited.add(key);
            const floor =
              state.floor +
              group.reduce(
                (sum, item) =>
                  sum + costs.partFloor(item.part.id, item.quantity),
                0,
              );
            if (
              overBudget(floor + suffix, bounds.authorized, bounds.exclusive)
            ) {
              reject(
                "budget-bound",
                "Known minimum item charges exceed the authorized ceiling.",
              );
              continue;
            }
            const coverage =
              state.coverage +
              group.reduce(
                (total, item) =>
                  total + Number(costs.priceCoverage(item.part.id)),
                0,
              );
            const preference =
              state.preference +
              group
                .flatMap(({ part }) => planningChecks(context, part))
                .filter(
                  ({ priority, value }) =>
                    priority !== "required" && value === true,
                ).length;
            const benchmark =
              state.benchmark +
              group.reduce(
                (total, { part }) => total + (priorities.get(part.id) ?? 0),
                0,
              );
            if (finalStage) {
              addCompleted({
                draft,
                key,
                floor,
                coverage,
                evidence: state.evidence,
                preference,
                benchmark,
              });
              continue;
            }
            let findings: Finding[] = [];
            if (group.length) {
              diagnostics.checked++;
              if (
                group.length === 1 &&
                group[0].quantity === 1 &&
                !group[0].locked
              )
                findings = engine.evaluateCandidate(
                  scopedCompatibility(
                    context,
                    draftForCandidate(state.draft, draft, kind),
                  ),
                  group[0].part,
                ).findings;
              else
                findings = engine.evaluate(
                  scopedCompatibility(context, draft),
                ).checks;
            }
            const conflict = findings.find(
              ({ rule, status }) =>
                status === "incompatible" &&
                safePartial.has(rule) &&
                (!["cooler-mount", "air-cooler-fit", "radiator-fit"].includes(
                  rule,
                ) ||
                  draft.some(({ part }) => part.kind === "cooling")),
            );
            if (conflict) {
              const locked = fixed.entries.find(({ part }) =>
                conflict.affected.includes(part.id),
              );
              reject(
                conflict.rule,
                locked
                  ? `${locked.locked ? "Locked" : "Owned"} ${locked.part.name}: ${conflict.summary}`
                  : conflict.summary,
              );
              continue;
            }
            const evidence =
              state.evidence +
              findings.filter(({ status }) => status === "verified").length;
            next.push({
              draft,
              key,
              floor,
              coverage,
              evidence,
              preference,
              benchmark,
            });
          }
        }
        if (next.length > caps.beam) limits.add("beam");
        states = selectBeam(next, caps.beam);
        controls.progress?.({
          category: kind,
          considered: diagnostics.considered,
          checked: diagnostics.checked,
          completed: diagnostics.completed,
        });
      }
      const candidates = recommend(complete, context);
      diagnostics.benchmarkCoverage = {
        workload: context.benchmarkWorkload ?? context.requirements.workload,
        cpu: new Set(
          measured
            .filter(({ evidence }) => evidence?.identity.kind === "cpu")
            .map(({ componentId }) => componentId),
        ).size,
        gpu: new Set(
          measured
            .filter(({ evidence }) => evidence?.identity.kind === "gpu")
            .map(({ componentId }) => componentId),
        ).size,
        completedWithEvidence: complete.filter(({ draft }) =>
          draft.some(({ part }) => benchmarkParts.has(part.id)),
        ).length,
      };
      diagnostics.elapsedMs = Number(Math.max(0, now() - started).toFixed(2));
      diagnostics.status = candidates.length
        ? "found"
        : limits.size
          ? "not-found-within-limits"
          : "infeasible-in-pool";
      diagnostics.limits = [...limits];
      diagnostics.reasons = [...reasons.values()]
        .sort((a, b) => b.count - a.count || compareText(a.code, b.code))
        .slice(0, 16);
      if (reasons.has("budget-bound") || reasons.has("budget"))
        diagnostics.suggestions.push(
          "Compare lower-cost documented parts, reuse compatible owned parts, or review the authorized budget.",
        );
      if (
        reasons.has("locked-conflict") ||
        diagnostics.reasons.some(({ description }) =>
          description.startsWith("Locked "),
        )
      )
        diagnostics.suggestions.push(
          "Review the named locked component and its documented support in the Manual Builder.",
        );
      if (candidates.some(({ eligibility }) => eligibility === "provisional"))
        diagnostics.suggestions.push(
          "Confirm shipping, current offers, and missing hardware evidence before treating a provisional build as eligible.",
        );
      if (limits.size && (!candidates.length || !diagnostics.verified))
        diagnostics.suggestions.push(
          "Try a larger search scope or add reviewed candidates for the required platform.",
        );
      return detailedOptimizationSchema.parse({
        candidates,
        diagnostics,
        evidenceVersion: engine.evidenceVersion,
        unresolvedConstraints: [
          ...new Set(
            candidates.flatMap(({ unresolved }) =>
              unresolved.map((item) => item.slice(0, 400)),
            ),
          ),
        ].slice(0, 50),
      });
    },
  };
}

// BIOS metadata applies only when the new motherboard snapshot agrees with the current draft.
function draftForCandidate(previous: Draft, next: Draft, kind: string) {
  return kind === "motherboard" ? next : previous;
}

export const optimizationEngine = createOptimizationEngine();
