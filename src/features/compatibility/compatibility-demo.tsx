"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { demoComponents } from "@/features/catalog/model/demo-provider";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { CompatibilityBadge } from "./manual-compatibility";

const cases = {
  match: {
    label: "Matching sample sockets",
    ids: ["demo-cpu-a", "demo-board-a"],
  },
  mismatch: {
    label: "Mismatched sample sockets",
    ids: ["demo-cpu-b", "demo-board-a"],
  },
  unknown: { label: "Missing socket specification", ids: ["demo-cpu-a"] },
} as const;
type Scenario = keyof typeof cases;
const sampleResults = Object.fromEntries(
  Object.entries(cases).map(([id, scenario]) => {
    const draft = demoComponents
      .filter((part) => scenario.ids.some((partId) => partId === part.id))
      .map((part) => ({ part, quantity: 1, locked: false }));
    return [
      id,
      compatibilityEngine
        .evaluate({ draft })
        .checks.find(({ rule }) => rule === "cpu-socket"),
    ];
  }),
);

export function CompatibilityDemo() {
  const [scenario, setScenario] = useState<Scenario>("match");
  const result = sampleResults[scenario];
  return (
    <div className="feature-grid">
      <Card className="feature-card">
        <h2>
          <ShieldCheck size={19} /> Sample socket check
        </h2>
        <p className="muted">Fictional components</p>
        <label className="feature-input">
          Demonstration scenario
          <select
            value={scenario}
            onChange={({ target }) => {
              if (Object.hasOwn(cases, target.value))
                setScenario(target.value as Scenario);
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
      {result && (
        <Card className="feature-card feature-output" aria-live="polite">
          <h2>CPU and motherboard</h2>
          <CompatibilityBadge status={result.status} />
          <p>{result.summary}</p>
        </Card>
      )}
    </div>
  );
}
