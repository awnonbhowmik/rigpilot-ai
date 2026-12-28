"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const cases = {
  match: {
    label: "Matching sample sockets",
    verdict: "Sample match",
    tone: "green",
    detail: "The processor and motherboard both specify fixture socket A.",
  },
  mismatch: {
    label: "Mismatched sample sockets",
    verdict: "Sample incompatibility",
    tone: "amber",
    detail:
      "The processor specifies fixture socket A. The motherboard specifies fixture socket B.",
  },
  unknown: {
    label: "Missing socket specification",
    verdict: "Insufficient information",
    tone: "neutral",
    detail:
      "A socket specification is missing. The example cannot be verified.",
  },
} as const;

export function CompatibilityDemo() {
  const [scenario, setScenario] = useState<keyof typeof cases>("match");
  const selected = cases[scenario];
  return (
    <div className="feature-grid">
      <Card className="feature-card">
        <h2>
          <ShieldCheck size={19} /> Sample socket check
        </h2>
        <label className="feature-input">
          Demonstration scenario
          <select
            value={scenario}
            onChange={(event) => {
              const next = event.target.value;
              if (next === "match" || next === "mismatch" || next === "unknown")
                setScenario(next);
            }}
          >
            {Object.entries(cases).map(([id, item]) => (
              <option key={id} value={id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </Card>
      <Card className="feature-card feature-output" aria-live="polite">
        <h2>CPU and motherboard</h2>
        <Badge tone={selected.tone}>{selected.verdict}</Badge>
        <p>{selected.detail}</p>
      </Card>
    </div>
  );
}
