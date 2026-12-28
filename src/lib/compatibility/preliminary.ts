import type { CompatibilityResult, Component } from "@/types/domain";
import { aggregate } from "./engine";
import { evaluateRule } from "./rule";
import { cpuSocket } from "./rules/platform";
import { boardMemoryGeneration } from "./rules/memory";
import { gpuClearance, motherboardCase } from "./rules/physical";

export const preliminaryCompatibility = {
  evaluate(parts: readonly Component[]): CompatibilityResult {
    const selected = {
      draft: parts.map((part) => ({ part, quantity: 1, locked: false })),
      options: {},
      userEvidence: [],
    };
    const evaluate = (rule: typeof cpuSocket, draft = selected.draft) =>
      evaluateRule(rule, { ...selected, draft }, new Map());
    const kits = selected.draft.filter(({ part }) => part.kind === "memory");
    const memory = kits.length
      ? kits.map((kit, index) => ({
          ...evaluate(boardMemoryGeneration, [
            kit,
            ...selected.draft.filter(({ part }) => part.kind !== "memory"),
          ]),
          rule: `memory-generation-${index + 1}`,
        }))
      : [evaluate(boardMemoryGeneration)];
    const result = aggregate(
      [
        evaluate(cpuSocket),
        ...memory,
        evaluate(motherboardCase),
        evaluate(gpuClearance),
      ],
      "legacy",
    );
    return {
      overall: result.overall,
      checks: result.checks.flatMap(({ status, rule, summary, sources }) =>
        status === "not-applicable" ? [] : [{ rule, status, summary, sources }],
      ),
    };
  },
};
