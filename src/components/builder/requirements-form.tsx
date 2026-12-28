"use client";

import { saveCompatibilitySettings } from "./compatibility-store";
import { useState, type FormEvent } from "react";
import { ArrowRight, ClipboardCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { defaultRetailerPreferences } from "@/config/retailers";
import { formatCents, parseDollarInput } from "@/lib/validation/money";
import { buildRequirementsSchema } from "@/schemas/domain";
import type { BuildRequirements } from "@/types/domain";

const workloads: Record<BuildRequirements["workload"], string> = {
  gaming: "Gaming",
  development: "Software development",
  linux: "Linux workstation",
  "machine-learning": "AI and machine learning",
  office: "Office",
  nas: "NAS",
  general: "General purpose",
};

export function RequirementsForm() {
  const [brief, setBrief] = useState<BuildRequirements | null>(null);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = buildRequirementsSchema.safeParse({
      budgetCents: parseDollarInput(String(data.get("budget") ?? "")),
      notes: data.get("notes"),
      workload: data.get("workload"),
      operatingSystem: data.get("os"),
      preferences: defaultRetailerPreferences,
      lockedComponentIds: [],
    });
    setSaved("");
    setBrief(result.success ? result.data : null);
    setError(
      result.success
        ? ""
        : "Enter a valid budget and describe your workload in 1–1500 characters.",
    );
  }

  return (
    <div className="feature-grid">
      <Card className="feature-card">
        <h2>
          <Sparkles size={19} /> Build requirements
        </h2>
        <form className="feature-form" onSubmit={handleSubmit}>
          <label>
            Budget (USD)
            <input
              name="budget"
              inputMode="decimal"
              placeholder="1500.00"
              maxLength={13}
              required
            />
          </label>
          <div className="form-columns">
            <label>
              Primary workload
              <select name="workload" defaultValue="gaming">
                {Object.entries(workloads).map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Operating system
              <select name="os" defaultValue="either">
                <option value="either">Either</option>
                <option value="windows">Windows</option>
                <option value="linux">Linux</option>
              </select>
            </label>
          </div>
          <label>
            What do you need this PC to do?
            <textarea
              name="notes"
              placeholder="For example, play games at 1440p or run several Linux virtual machines."
              rows={5}
              maxLength={1500}
              required
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div>
            <Button type="submit">
              Preview build brief <ArrowRight size={17} />
            </Button>
          </div>
        </form>
      </Card>
      <Card className="feature-card feature-output" aria-live="polite">
        <span className="tile tile-purple">
          <ClipboardCheck size={21} />
        </span>
        <h2>Build brief</h2>
        {brief ? (
          <>
            <Badge tone="purple">Demo preview</Badge>
            <dl className="detail-list">
              <div>
                <dt>Budget</dt>
                <dd>{formatCents(brief.budgetCents)}</dd>
              </div>
              <div>
                <dt>Workload</dt>
                <dd>{workloads[brief.workload]}</dd>
              </div>
              <div>
                <dt>Operating system</dt>
                <dd className="capitalize">{brief.operatingSystem}</dd>
              </div>
            </dl>
            <p className="brief-notes">{brief.notes}</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const result = saveCompatibilitySettings({
                  requirements: brief,
                });
                setSaved(
                  result.error ?? "Build brief applied to the Manual Builder.",
                );
              }}
            >
              Apply brief to Manual Builder
            </Button>
            {saved && <p role="status">{saved}</p>}
          </>
        ) : (
          <p>
            Preview your budget, workload, and operating system here. The demo
            keeps your input in this page and makes zero provider requests.
          </p>
        )}
      </Card>
    </div>
  );
}
