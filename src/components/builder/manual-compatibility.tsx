"use client";

import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { preliminaryCompatibility } from "@/lib/compatibility/preliminary";
import type { CompatibilityResult } from "@/types/domain";
import { useManualDraft } from "./draft-store";

const indicators = {
  verified: { label: "Verified", tone: "green" },
  incompatible: { label: "Incompatible", tone: "amber" },
  warning: { label: "Warning", tone: "amber" },
  "insufficient-information": {
    label: "Insufficient information",
    tone: "neutral",
  },
} as const satisfies Record<
  CompatibilityResult["overall"],
  { label: string; tone: string }
>;

export function ManualCompatibility() {
  const draft = useManualDraft();
  const result = preliminaryCompatibility.evaluate(
    draft.map(({ part }) => part),
  );
  return (
    <Card className="feature-card draft-compatibility">
      <h2>
        <ShieldCheck size={19} /> Preliminary compatibility
      </h2>
      <p className="muted">
        Checks CPU socket, RAM generation, motherboard size and GPU clearance.
        BIOS, power and thermal validation are still pending.
      </p>
      <ul className="draft-checks" aria-live="polite">
        {result.checks.map(({ rule, status, summary }) => (
          <li key={rule}>
            <Badge tone={indicators[status].tone}>
              {indicators[status].label}
            </Badge>
            <span>{summary}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
