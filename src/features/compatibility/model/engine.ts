import {
  editDraft,
  quantityLimit,
  type Draft,
} from "@/features/catalog/model/draft";
import { componentSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import {
  contextSchema,
  type CompatibilityContext,
  type ValidatedContext,
} from "./context";
import {
  bundledEvidence,
  evidenceBundleSchema,
  type Evidence,
  type EvidenceBundle,
} from "./evidence";
import { compatibilityRules } from "./registry";
import { evaluateRule } from "./rule";
import type { CompatibilityReport, Finding } from "./result";

export type CandidateStatus = "verified" | "needs-evidence" | "incompatible";
export type CandidateResult = {
  status: CandidateStatus;
  findings: Finding[];
  draft?: Draft;
  hardConstraints: CompatibilityReport["hardConstraints"];
  reason?: string;
};

export interface CompatibilityEngine {
  readonly evidenceVersion: string;
  evaluate(context: CompatibilityContext): CompatibilityReport;
  evaluateCandidate(
    context: CompatibilityContext,
    component: Component,
    replaceId?: string,
  ): CandidateResult;
}

export function aggregate(
  checks: Finding[],
  evidenceVersion: string,
): CompatibilityReport {
  const counts = {
    verified: 0,
    incompatible: 0,
    warning: 0,
    "insufficient-information": 0,
    "not-applicable": 0,
  };
  for (const check of checks) counts[check.status]++;
  const unresolved = checks.some(
    (check) => check.blocksCompletion && check.status !== "incompatible",
  );
  return {
    evidenceVersion,
    checks,
    counts,
    complete: !checks.some((check) => check.blocksCompletion),
    hardConstraints: counts.incompatible
      ? "conflict"
      : unresolved
        ? "unresolved"
        : "pass",
    overall: counts.incompatible
      ? "incompatible"
      : unresolved
        ? "insufficient-information"
        : counts.warning
          ? "warning"
          : counts.verified
            ? "verified"
            : "insufficient-information",
  };
}

export function createCompatibilityEngine(
  bundle: EvidenceBundle = bundledEvidence,
): CompatibilityEngine {
  const { version, records } = evidenceBundleSchema.parse(bundle);
  const index = new Map<string, Evidence[]>();
  for (const record of records) {
    const prior = index.get(record.subjectId) ?? [];
    prior.push(record);
    index.set(record.subjectId, prior);
  }
  function validate(raw: CompatibilityContext) {
    const input = contextSchema.parse(raw);
    if (input.evidenceVersion && input.evidenceVersion !== version)
      throw new RangeError("The requested evidence version is unavailable.");
    return input;
  }
  function evaluate(input: ValidatedContext) {
    const supplemental = new Map(index);
    for (const item of input.userEvidence) {
      supplemental.set(item.subjectId, [
        ...(supplemental.get(item.subjectId) ?? []),
        { ...item, status: "user" },
      ]);
    }
    return aggregate(
      compatibilityRules.map((rule) => evaluateRule(rule, input, supplemental)),
      version,
    );
  }
  return {
    evidenceVersion: version,
    evaluate(raw) {
      return evaluate(validate(raw));
    },
    evaluateCandidate(raw, candidate, replaceId) {
      const input = validate(raw);
      const explicit = replaceId
        ? input.draft.find(({ part }) => part.id === replaceId)
        : undefined;
      const conflict = (reason: string): CandidateResult => ({
        status: "incompatible",
        hardConstraints: "conflict",
        findings: [],
        reason,
      });
      const parsed = componentSchema.safeParse(candidate);
      if (!parsed.success)
        return conflict("This candidate has invalid catalog specifications.");
      const component = parsed.data;
      if (replaceId && (!explicit || explicit.part.kind !== component.kind))
        return conflict(
          "The replacement must be from the same hardware category.",
        );
      if (
        input.requirements?.lockedComponentIds.some(
          (id) =>
            id !== component.id &&
            input.draft.some(
              ({ part }) =>
                part.id === id &&
                (explicit?.part.id === id ||
                  (part.kind === component.kind &&
                    quantityLimit(part.kind) === 1)),
            ),
        )
      )
        return conflict(
          "The existing component is locked in the build requirements.",
        );
      if (explicit?.locked && explicit.part.id !== component.id)
        return conflict("Unlock the existing component to replace it.");
      if (
        explicit &&
        explicit.part.id !== component.id &&
        input.draft.some(({ part }) => part.id === component.id)
      )
        return conflict("That component is already selected.");
      const next =
        explicit && explicit.part.id !== component.id
          ? {
              draft: input.draft.map((entry) =>
                entry === explicit ? { ...entry, part: component } : entry,
              ),
            }
          : editDraft(input.draft, { type: "add", part: component });
      if (next.error) return conflict(next.error);
      const report = evaluate({ ...input, draft: next.draft });
      const relevant = report.checks.filter(
        (finding) =>
          finding.status !== "not-applicable" &&
          finding.affected.includes(component.id),
      );
      const status = relevant.some(({ status }) => status === "incompatible")
        ? "incompatible"
        : relevant.length >= 3 &&
            relevant.every(
              ({ status, blocksCompletion }) =>
                status === "verified" && !blocksCompletion,
            )
          ? "verified"
          : "needs-evidence";
      return {
        status,
        findings: relevant,
        draft: next.draft,
        hardConstraints: report.hardConstraints,
      };
    },
  };
}

export const compatibilityEngine = createCompatibilityEngine();
