import type { Component } from "@/types/domain";
import type { ValidatedContext, Importance } from "./context";
import type { Evidence, Facts } from "./evidence";
import type { Category, Finding } from "./result";

type Part<K> = Extract<Component, { kind: K }>;
type Specs = Finding["specs"];
export type Verdict = Pick<Finding, "status" | "summary"> &
  Partial<Pick<Finding, "specs" | "missing" | "nature" | "resolution">> & {
    exactEvidence?: boolean;
  };
export const pass = (summary: string, specs?: Specs): Verdict => ({
  status: "verified",
  summary,
  specs,
});
export const fail = (summary: string, specs?: Specs): Verdict => ({
  status: "incompatible",
  summary,
  specs,
});
export const warn = (
  summary: string,
  specs?: Specs,
  nature?: Verdict["nature"],
): Verdict => ({ status: "warning", summary, specs, nature });
export const unknown = (
  item: string,
  summary = `Required information is unavailable: ${item}.`,
  specs?: Specs,
): Verdict => ({
  status: "insufficient-information",
  summary,
  missing: [item],
  specs,
});
export const na = (summary: string): Verdict => ({
  status: "not-applicable",
  summary,
});
export function compare(
  result: boolean | undefined,
  subject: string,
  specs?: Specs,
): Verdict {
  if (result === undefined) return unknown(subject, undefined, specs);
  return result
    ? pass(`${subject} matches the recorded limits.`, specs)
    : fail(`${subject} conflicts with the recorded limits.`, specs);
}

export function summarize(verdicts: Verdict[], otherwise: Verdict): Verdict {
  const rank = [
    "incompatible",
    "insufficient-information",
    "warning",
    "verified",
    "not-applicable",
  ] as const;
  const selected = rank.flatMap((status) =>
    verdicts.filter((item) => item.status === status),
  )[0];
  return selected
    ? {
        ...selected,
        summary: verdicts
          .filter((item) => item.status === selected.status)
          .map((item) => item.summary)
          .join(" ")
          .slice(0, 400),
        missing: [...new Set(verdicts.flatMap((item) => item.missing ?? []))],
      }
    : otherwise;
}

export type Evaluation = {
  input: ValidatedContext;
  part: <K extends Component["kind"]>(kind: K) => Part<K> | undefined;
  entries: <K extends Component["kind"]>(
    kind: K,
  ) => { part: Part<K>; quantity: number; locked: boolean }[];
  field: <K extends keyof Facts>(
    subject: Component | string | undefined,
    key: K,
    related?: Component,
  ) => Facts[K] | undefined;
  reference: (subject: Component | undefined) => void;
};
export type Rule = {
  id: string;
  version: number;
  title: string;
  category: Category;
  resolution: string;
  importance: Importance | ((c: ValidatedContext) => Importance);
  run: (evaluation: Evaluation) => Verdict;
};

export function group(category: Category) {
  return (
    id: string,
    title: string,
    resolution: string,
    run: Rule["run"],
    importance: Rule["importance"] = "required",
  ): Rule => ({ id, title, category, resolution, run, version: 1, importance });
}

function signature(value: unknown): string {
  if (Array.isArray(value)) return JSON.stringify(value.map(signature));
  if (typeof value === "object" && value !== null)
    return JSON.stringify(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, entry]) => [key, signature(entry)]),
    );
  return JSON.stringify(value);
}

export function evaluateRule(
  rule: Rule,
  input: ValidatedContext,
  index: ReadonlyMap<string, readonly Evidence[]>,
): Finding {
  const used = new Map<string, Component>();
  const records = new Set<Evidence>();
  const conflicts = new Set<string>();
  const revisionMissing = new Set<string>();
  const mark = (part: Component | undefined) => {
    if (part) used.set(part.id, part);
  };
  const result = rule.run({
    input,
    reference: mark,
    part(kind) {
      const part = input.draft.find((item) => item.part.kind === kind)?.part;
      mark(part);
      return part as Part<typeof kind> | undefined;
    },
    entries(kind) {
      const entries = input.draft.filter((item) => item.part.kind === kind);
      entries.forEach(({ part }) => mark(part));
      return entries as {
        part: Part<typeof kind>;
        quantity: number;
        locked: boolean;
      }[];
    },
    field(subject, key, related) {
      if (!subject) return undefined;
      if (typeof subject !== "string") mark(subject);
      mark(related);
      const subjectId = typeof subject === "string" ? subject : subject.id;
      const revision =
        typeof subject !== "string" && subject.kind === "motherboard"
          ? (input.options.boardRevision ??
            input.options.productRevisions?.[subjectId])
          : input.options.productRevisions?.[subjectId];
      const recordsForField = (index.get(subjectId) ?? []).filter(
        (item) =>
          item.relatedId === related?.id && item.facts[key] !== undefined,
      );
      const matches = recordsForField.filter(
        (item) => !item.productRevision || item.productRevision === revision,
      );
      if (!matches.length && recordsForField.length && !revision)
        revisionMissing.add(`product revision for ${key}`);
      for (const item of matches) records.add(item);
      const snapshot =
        typeof subject === "string" || related
          ? undefined
          : key === "channels" && subject.kind === "cpu"
            ? subject.memoryChannels
            : key === "ecc" &&
                (subject.kind === "cpu" ||
                  subject.kind === "motherboard" ||
                  subject.kind === "memory")
              ? subject.ecc
              : key === "memoryMaxGiB" && subject.kind === "cpu"
                ? subject.memoryMaxGiB
                : key === "memoryMaxGiB" && subject.kind === "motherboard"
                  ? subject.maxMemoryGiB
                  : key === "activeDisplays" && subject.kind === "gpu"
                    ? subject.maxDisplays
                    : key === "gpuClearanceMm" && subject.kind === "case"
                      ? subject.maxGpuLengthMm
                      : key === "coolerClearanceMm" && subject.kind === "case"
                        ? subject.maxCoolerHeightMm
                        : key === "psuClearanceMm" && subject.kind === "case"
                          ? subject.maxPsuLengthMm
                          : key === "registered" && subject.kind === "memory"
                            ? subject.registered
                            : key === "dimmHeightMm" &&
                                subject.kind === "memory"
                              ? subject.dimmHeightMm
                              : undefined;
      const values = [
        ...matches.map((item) => item.facts[key]),
        ...(snapshot === undefined ? [] : [snapshot]),
      ];
      if (key === "osSupport" && values.length > 1) {
        return values.flatMap((value) =>
          Array.isArray(value) ? value : [],
        ) as Facts[typeof key];
      }
      if (new Set(values.map(signature)).size > 1) {
        conflicts.add(key);
        return undefined;
      }
      return values[0] as Facts[typeof key] | undefined;
    },
  });
  const evidence = [...records];
  const importance =
    typeof rule.importance === "function"
      ? rule.importance(input)
      : rule.importance;
  const mandatory =
    importance === "required" && result.status !== "not-applicable";
  const sources = [
    ...new Map(
      [...used.values()].map(({ source }) => [source.reference, source]),
    ).values(),
  ];
  const provisional =
    evidence.some(({ status }) => status !== "reviewed") ||
    [...used.values()].some(
      ({ id, source }) =>
        source.mode !== "external" ||
        (!source.verifiedAt &&
          !(
            result.exactEvidence &&
            evidence.some(
              (record) => record.subjectId === id || record.relatedId === id,
            )
          )),
    );
  const uncertainty = [...conflicts].map(
    (name) => `reconcile conflicting evidence for ${name}`,
  );
  const findings =
    conflicts.size || revisionMissing.size
      ? unknown(
          [...uncertainty, ...revisionMissing].join(", "),
          conflicts.size
            ? "Recorded sources disagree. Resolve the conflicting specifications before relying on this check."
            : "The evidence applies to a specific product revision.",
          result.specs,
        )
      : result;
  const downgraded = provisional && findings.status === "verified";
  const status =
    downgraded || (!mandatory && findings.status === "incompatible")
      ? "warning"
      : findings.status;
  return {
    rule: rule.id,
    version: rule.version,
    title: rule.title,
    category: rule.category,
    affected: [...used.keys()],
    specs: findings.specs ?? {},
    status,
    summary: downgraded
      ? `${findings.summary} Some inputs are unreviewed or illustrative.`.slice(
          0,
          400,
        )
      : findings.summary,
    severity:
      status === "incompatible"
        ? "error"
        : status === "warning" ||
            (mandatory && status === "insufficient-information")
          ? "warning"
          : "info",
    nature:
      findings.nature ??
      (mandatory || importance === "required" ? "fact" : "preference"),
    sources,
    evidence,
    missing: [
      ...new Set([
        ...(findings.missing ?? []),
        ...uncertainty,
        ...revisionMissing,
        ...(downgraded ? ["independently reviewed specifications"] : []),
      ]),
    ],
    resolution: findings.resolution ?? rule.resolution,
    mandatory,
    blocksCompletion:
      mandatory &&
      (status === "incompatible" ||
        status === "insufficient-information" ||
        downgraded ||
        findings.nature === "estimate"),
  };
}

export function orderedVersion(
  installed: string,
  minimum: string,
  order?: string[],
): boolean | undefined {
  if (installed === minimum) return true;
  const have = order?.indexOf(installed) ?? -1;
  const need = order?.indexOf(minimum) ?? -1;
  return have >= 0 && need >= 0 ? have >= need : undefined;
}

export function numericVersion(
  installed: string,
  minimum: string,
): boolean | undefined {
  const pattern = /^\d{1,5}(?:\.\d{1,5}){0,5}$/;
  if (!pattern.test(installed) || !pattern.test(minimum)) return undefined;
  const have = installed.split(".").map(Number);
  const need = minimum.split(".").map(Number);
  for (let i = 0; i < Math.max(have.length, need.length); i++) {
    const diff = (have[i] ?? 0) - (need[i] ?? 0);
    if (diff) return diff > 0;
  }
  return true;
}
