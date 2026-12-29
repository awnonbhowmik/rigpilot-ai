"use client";

import { useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import {
  categories,
  type CompatibilityReport,
  type Finding,
} from "@/features/compatibility/model/result";
import type { Draft } from "@/features/catalog/model/draft";
import { useManualDraft } from "../builder/draft-store";
import { useCompatibilitySettings } from "./compatibility-store";

const indicators = {
  verified: { label: "Verified", tone: "green" },
  incompatible: { label: "Incompatible", tone: "amber" },
  warning: { label: "Warning", tone: "amber" },
  "insufficient-information": {
    label: "Insufficient information",
    tone: "neutral",
  },
  "not-applicable": { label: "Not applicable", tone: "neutral" },
} as const;

export function CompatibilityBadge({ status }: { status: Finding["status"] }) {
  return (
    <Badge tone={indicators[status].tone}>{indicators[status].label}</Badge>
  );
}

export function useCompatibilityReport(draft: Draft) {
  const settings = useCompatibilitySettings();
  return useMemo(
    () => compatibilityEngine.evaluate({ draft, ...settings }),
    [draft, settings],
  );
}

export function ManualCompatibility() {
  const draft = useManualDraft();
  const result = useCompatibilityReport(draft);
  return <CompatibilityFindings draft={draft} result={result} expanded />;
}

export function CompatibilityFindings({
  draft,
  result,
  expanded = false,
}: {
  draft: Draft;
  result: CompatibilityReport;
  expanded?: boolean;
}) {
  const [category, setCategory] = useState("");
  const [severity, setSeverity] = useState("");
  const [inapplicable, setInapplicable] = useState(false);
  const names = new Map(draft.map(({ part }) => [part.id, part.name]));
  const counts = [
    ["verified", "Verified"],
    ["incompatible", "Incompatible"],
    ["warning", "Warnings"],
    ["insufficient-information", "Unresolved"],
  ] as const;
  const filtered = result.checks.filter(
    (item) =>
      (!category || item.category === category) &&
      (!severity || item.severity === severity) &&
      (inapplicable || item.status !== "not-applicable"),
  );
  return (
    <Card className="feature-card draft-compatibility compatibility-panel">
      <h2>
        <ShieldCheck size={19} /> Build compatibility
      </h2>
      <div className="compatibility-overview" aria-live="polite">
        <CompatibilityBadge status={result.overall} />
        <span>{result.complete ? "Complete" : "Incomplete or blocked"}</span>
        {counts.map(([status, label]) => (
          <span key={status}>
            {result.counts[status]} {label.toLowerCase()}
          </span>
        ))}
      </div>
      {draft.some(({ part }) => part.source.mode === "demonstration") && (
        <p className="muted">
          This draft includes fictional demonstration components.
        </p>
      )}
      {expanded && (
        <div className="compatibility-inputs">
          <label>
            Finding category
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">All categories</option>
              {Object.entries(categories).map(([key, label]) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Finding severity
            <select
              value={severity}
              onChange={(event) => setSeverity(event.target.value)}
            >
              <option value="">All severities</option>
              <option value="error">Errors</option>
              <option value="warning">Warnings</option>
              <option value="info">Information</option>
            </select>
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={inapplicable}
              onChange={(event) => setInapplicable(event.target.checked)}
            />{" "}
            Include not-applicable checks
          </label>
        </div>
      )}
      {expanded && !filtered.length && <p>No findings match those filters.</p>}
      {expanded ? (
        Object.entries(categories).map(([key, label]) => {
          const checks = filtered.filter((item) => item.category === key);
          return checks.length ? (
            <section key={key} className="compatibility-group">
              <h3>{label}</h3>
              <ul className="compatibility-rules">
                {checks.map((item) => (
                  <li key={item.rule}>
                    <div className="compatibility-rule-title">
                      <strong>{item.title}</strong>
                      <CompatibilityBadge status={item.status} />
                    </div>
                    <p>{item.summary}</p>
                    {item.status !== "not-applicable" && (
                      <details>
                        <summary>Technical details and evidence</summary>
                        <p className="muted">
                          {item.rule} v{item.version} · {item.nature}
                          {item.blocksCompletion ? " · Blocks completion" : ""}
                        </p>
                        {!!item.affected.length && (
                          <ul>
                            {item.affected.map((id) => (
                              <li key={id}>
                                {names.get(id) ?? id} <code>{id}</code>
                              </li>
                            ))}
                          </ul>
                        )}
                        {!!Object.keys(item.specs).length && (
                          <dl className="detail-list">
                            {Object.entries(item.specs).map(([key, value]) => (
                              <div key={key}>
                                <dt>{key}</dt>
                                <dd>{String(value)}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                        {!!item.missing.length && (
                          <p>Missing evidence: {item.missing.join(", ")}.</p>
                        )}
                        {(item.status !== "verified" ||
                          item.blocksCompletion) && <p>{item.resolution}</p>}
                        {item.evidence.map((record, index) => (
                          <div key={`${record.id}-${index}`}>
                            {record.url ? (
                              <a href={record.url} rel="noreferrer">
                                {record.manufacturer} · {record.id}
                              </a>
                            ) : (
                              <span>
                                {record.manufacturer} · {record.id}
                              </span>
                            )}
                            <p className="muted">
                              {record.status === "user"
                                ? "User-entered evidence"
                                : record.status === "fixture"
                                  ? "Demonstration evidence"
                                  : "Reviewed evidence"}{" "}
                              · retrieved {record.retrievedAt.slice(0, 10)}
                              {record.reviewedAt
                                ? ` · reviewed ${record.reviewedAt.slice(0, 10)}`
                                : ""}{" "}
                              · {record.license}
                            </p>
                            <pre className="compatibility-specs">
                              {JSON.stringify(record.facts, null, 2)}
                            </pre>
                          </div>
                        ))}
                        {!!item.sources.length && (
                          <ul>
                            {item.sources.map((source) => (
                              <li key={source.reference}>
                                {source.url ? (
                                  <a href={source.url} rel="noreferrer">
                                    {source.provider} · {source.reference}
                                  </a>
                                ) : (
                                  `${source.provider} · ${source.mode}`
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null;
        })
      ) : (
        <ul className="draft-checks">
          {filtered
            .filter((item) => item.status === "incompatible")
            .map((item) => (
              <li key={item.rule}>
                <CompatibilityBadge status={item.status} />
                <span>
                  <span>{item.summary}</span> {item.resolution}
                </span>
              </li>
            ))}
        </ul>
      )}
      <p className="muted">Evidence version {result.evidenceVersion}</p>
    </Card>
  );
}
