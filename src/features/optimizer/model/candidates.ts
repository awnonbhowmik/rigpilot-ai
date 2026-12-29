import {
  componentKinds,
  normalizeSearch,
  normalizeSocket,
} from "@/features/catalog/model/categories";
import { quantityLimit, type Draft } from "@/features/catalog/model/draft";
import type { Component } from "@/types/domain";
import { matchingCohortParts } from "@/features/catalog/model/candidate-selection";
import { reviewedRecordsFor } from "@/lib/hardware/status";
import type { OptimizationContext } from "./context";
import { compareText } from "./costing";
import type { PreferenceFinding } from "./result";

export type Kind = Component["kind"];
export type Constraint = {
  label: string;
  value: boolean | undefined;
  priority: "required" | "preferred" | "optional";
};
export const sequence = [
  "cpu",
  "motherboard",
  "memory",
  "gpu",
  "storage",
  "case",
  "cooling",
  "psu",
] as const;

export function draftKey(draft: Draft) {
  return JSON.stringify(
    draft
      .map(({ part, quantity }) => [part.id, quantity])
      .sort(([a], [b]) => compareText(String(a), String(b))),
  );
}

export function planningChecks(
  context: OptimizationContext,
  part: Component,
): Constraint[] {
  const plan = context.requirements.planning;
  if (!plan) return [];
  const answers: Constraint[] = [];
  function compare(
    key: string,
    label: string,
    actual: string | boolean | undefined,
    desired: string | boolean | undefined,
  ) {
    if (desired === undefined) return;
    answers.push({
      label,
      priority: plan?.priorities?.[key] ?? "preferred",
      value:
        actual === undefined
          ? undefined
          : typeof actual === "string" && typeof desired === "string"
            ? normalizeSearch(actual) === normalizeSearch(desired)
            : actual === desired,
    });
  }
  if (part.kind === "cpu") {
    compare(
      "cpuVendor",
      "Requested CPU manufacturer",
      part.manufacturer,
      plan.cpuVendor,
    );
    compare(
      "platform",
      "Requested CPU platform",
      part.socket ? normalizeSocket(part.socket) : undefined,
      plan.cpuPlatform,
    );
  }
  if (part.kind === "motherboard") {
    compare(
      "platform",
      "Requested motherboard platform",
      part.socket ? normalizeSocket(part.socket) : undefined,
      plan.cpuPlatform,
    );
    compare(
      "ddr",
      "Requested board memory generation",
      part.memoryGeneration,
      plan.ddr,
    );
  }
  if (part.kind === "memory")
    compare(
      "ddr",
      "Requested kit memory generation",
      part.generation,
      plan.ddr,
    );
  if (part.kind === "gpu") {
    const vendor = part.gpuManufacturer?.replace(
      /^Advanced Micro Devices(?:, Inc\.)?$/i,
      "AMD",
    );
    compare(
      "gpuVendor",
      "Requested graphics manufacturer",
      vendor,
      plan.gpuVendor,
    );
  }
  if (part.kind === "storage")
    compare(
      "storageInterface",
      "Requested storage interface",
      part.interface,
      plan.storageInterface,
    );
  if (part.kind === "cooling")
    compare(
      "cooling",
      "Requested cooling type",
      part.liquidCooled === undefined
        ? undefined
        : part.liquidCooled
          ? "liquid"
          : "air",
      plan.cooling,
    );
  return answers;
}

export const knownConflict = (context: OptimizationContext, part: Component) =>
  planningChecks(context, part).find(
    (item) => item.priority === "required" && item.value === false,
  );

export function planPreferences(metrics: Constraint[]): PreferenceFinding[] {
  return metrics.flatMap(({ label, value, priority }) =>
    priority === "required"
      ? []
      : [
          {
            label,
            priority,
            status:
              value === undefined ? "unresolved" : value ? "met" : "unmet",
          },
        ],
  );
}

export function fixedDraft(context: OptimizationContext) {
  const locked = new Set(context.requirements.lockedComponentIds);
  const present = new Set(context.draft.map(({ part }) => part.id));
  const missing = [...locked].filter((id) => !present.has(id));
  const entries = new Map(
    context.draft
      .filter(({ part, locked: isLocked }) => isLocked || locked.has(part.id))
      .map((entry) => [entry.part.id, { ...entry, locked: true }]),
  );
  for (const item of context.owned) {
    if (!entries.has(item.part.id)) {
      const saved = context.draft.find(({ part }) => part.id === item.part.id);
      entries.set(item.part.id, {
        part: saved?.part ?? item.part,
        quantity: item.quantity,
        locked: false,
      });
    }
  }
  return { entries: [...entries.values()], missing };
}

type PartCost = {
  partFloor(id: string, quantity: number): number;
  priceCoverage(id: string): boolean;
};
export function candidatePools(
  context: OptimizationContext,
  costs: PartCost,
  reject: (code: string, reason: string) => void,
  priorities = new Map<string, number>(),
) {
  // Draft and owned snapshots take precedence over the catalog copy.
  const parts = new Map(context.components.map((part) => [part.id, part]));
  for (const item of context.owned) parts.set(item.part.id, item.part);
  for (const item of context.draft) parts.set(item.part.id, item.part);
  const fixed = fixedDraft(context).entries;
  const owned = new Set(context.owned.map(({ part }) => part.id));
  const evidence = new Map<string, number>();
  const pool = matchingCohortParts({
    workload: context.requirements.workload,
    cuda: !!context.options.cuda || !!context.requirements.minimums?.cuda,
  });
  function grouping(part: Component) {
    if (part.kind === "cpu" || part.kind === "motherboard")
      return normalizeSocket(part.socket ?? "");
    if (part.kind === "memory") return part.generation ?? "";
    if (part.kind === "gpu") return part.gpuManufacturer?.toLowerCase() ?? "";
    return "";
  }
  const result = Object.fromEntries(
    componentKinds.map((kind) => [kind, [] as Component[]]),
  ) as Record<Kind, Component[]>;
  for (const part of parts.values()) {
    const conflict = knownConflict(context, part);
    if (conflict && !fixed.some((item) => item.part.id === part.id)) {
      reject(
        "planning",
        conflict.label + " conflicts with a mandatory requirement.",
      );
      continue;
    }
    if (
      context.options.cuda?.importance === "required" ||
      context.requirements.minimums?.cuda
    ) {
      if (
        part.kind === "gpu" &&
        part.cuda === false &&
        !fixed.some((item) => item.part.id === part.id)
      ) {
        reject("cuda", "Graphics card explicitly lacks CUDA support.");
        continue;
      }
    }
    const sourceScore =
      Number(Boolean(part.source.verifiedAt)) * 2 +
      Number(Boolean(part.modelNumbers?.length)) +
      Number(pool.has(part.id)) * 2 +
      Math.min(4, reviewedRecordsFor(part.id).length);
    evidence.set(part.id, sourceScore);
    result[part.kind].push(part);
  }
  let truncated = false;
  const total = Object.fromEntries(
    componentKinds.map((kind) => [kind, result[kind].length]),
  );
  for (const kind of componentKinds) {
    const ranked = result[kind]
      .map((part) => ({
        part,
        owned: owned.has(part.id),
        price: costs.priceCoverage(part.id),
        floor: costs.partFloor(part.id, 1),
        preferred: planningChecks(context, part).filter(
          ({ value }) => value === true,
        ).length,
      }))
      .sort(
        (a, b) =>
          Number(b.owned) - Number(a.owned) ||
          b.preferred - a.preferred ||
          (priorities.get(b.part.id) ?? 0) - (priorities.get(a.part.id) ?? 0) ||
          Number(b.price) - Number(a.price) ||
          (a.price && b.price ? a.floor - b.floor : 0) ||
          (evidence.get(b.part.id) ?? 0) - (evidence.get(a.part.id) ?? 0) ||
          compareText(a.part.id, b.part.id),
      );
    // Round-robin platform or generation groups before narrowing the search.
    const groups = new Map<string, Component[]>();
    for (const { part } of ranked) {
      const key =
        grouping(part) +
        (priorities.size && (part.kind === "cpu" || part.kind === "gpu")
          ? `:${priorities.has(part.id)}`
          : "");
      const group = groups.get(key) ?? [];
      group.push(part);
      groups.set(key, group);
    }
    const selected = new Map(
      fixed
        .filter(({ part }) => part.kind === kind)
        .map(({ part }) => [part.id, part]),
    );
    for (
      let position = 0;
      position < ranked.length && selected.size < context.limits.perCategory;
      position++
    ) {
      for (const group of groups.values()) {
        const part = group[position];
        if (part) selected.set(part.id, part);
        if (selected.size >= context.limits.perCategory) break;
      }
    }
    if (selected.size < result[kind].length) truncated = true;
    result[kind] = [...selected.values()];
  }
  return { parts: result, truncated, total };
}

function entry(part: Component, quantity: number) {
  return { part, quantity, locked: false };
}
const capacity = (part: Component) =>
  part.kind === "memory"
    ? part.capacityGiB
    : part.kind === "storage"
      ? part.capacityGB
      : undefined;

export function optionsFor(
  context: OptimizationContext,
  kind: Kind,
  pool: Component[],
  selection: Draft,
  fixed: Draft,
) {
  const locks = fixed.filter(({ part }) => part.kind === kind);
  const options = new Map<string, Draft>();
  const append = (items: Draft) => options.set(draftKey(items), items);
  const current = context.draft.filter(({ part }) => part.kind === kind);
  const sameLocks = locks.every((lock) =>
    current.some(
      ({ part, quantity }) =>
        part.id === lock.part.id && quantity === lock.quantity,
    ),
  );
  if (quantityLimit(kind) === 1) {
    if (locks.length) return { options: [locks], truncated: false };
    const dedicated =
      context.options.cuda?.importance === "required" ||
      context.requirements.minimums?.cuda ||
      context.options.vramGiB?.importance === "required" ||
      (context.requirements.planning?.priorities?.gpuVendor === "required" &&
        !!context.requirements.planning.gpuVendor) ||
      (context.requirements.planning?.priorities?.acceleration === "required" &&
        context.requirements.planning.gpuAcceleration === true);
    for (const part of pool) append([entry(part, 1)]);
    const cpu = selection.find(({ part }) => part.kind === "cpu")?.part;
    if (
      (kind === "cooling" &&
        !(
          context.requirements.planning?.priorities?.cooling === "required" &&
          context.requirements.planning.cooling === "liquid"
        )) ||
      (kind === "gpu" &&
        !dedicated &&
        (cpu?.kind !== "cpu" || cpu.integratedGraphics !== false))
    )
      append([]);
    return { options: [...options.values()], truncated: false };
  }
  if (locks.length) append(locks);
  if (current.length && sameLocks)
    append(
      current.map(
        (item) => locks.find(({ part }) => part.id === item.part.id) ?? item,
      ),
    );
  const consumed = locks.reduce((n, item) => n + item.quantity, 0);
  const slots = quantityLimit(kind) - consumed;
  const available = pool.filter(
    (part) => !locks.some((item) => item.part.id === part.id),
  );
  const target =
    kind === "memory"
      ? (context.options.ramGiB?.value ?? context.requirements.minimums?.ramGiB)
      : (context.options.storageGB?.value ??
        context.requirements.minimums?.storageGB);
  const lockedCapacity = locks.reduce(
    (total, item) => total + (capacity(item.part) ?? 0) * item.quantity,
    0,
  );
  for (const part of available) {
    const size = capacity(part);
    const minimum =
      size && target !== undefined
        ? Math.max(1, Math.ceil((target - lockedCapacity) / size))
        : 1;
    const currentOwned = context.owned.find(
      ({ part: stocked }) => part.id === stocked.id,
    )?.quantity;
    for (const quantity of new Set([
      1,
      2,
      minimum,
      minimum + 1,
      currentOwned ?? 1,
    ])) {
      if (quantity <= slots) append([...locks, entry(part, quantity)]);
    }
  }
  if (slots >= 2) {
    for (let i = 0; i < Math.min(available.length, 4); i++) {
      for (const other of available.slice(i + 1, 6)) {
        append([...locks, entry(available[i], 1), entry(other, 1)]);
      }
    }
  }
  const truncated =
    (available.length > 1 && slots >= 2) ||
    (available.length > 0 && slots >= 3);
  return { options: [...options.values()], truncated };
}
