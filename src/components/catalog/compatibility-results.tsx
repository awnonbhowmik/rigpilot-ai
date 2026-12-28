"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { SourceBadge, SourceDate } from "@/components/catalog/source-info";
import { useManualDraft } from "@/components/builder/draft-store";
import { useCompatibilitySettings } from "@/components/builder/compatibility-store";
import { categoryLabels } from "@/lib/catalog/categories";
import { compatibilityEngine } from "@/lib/compatibility/engine";
import {
  compatibilityFilters,
  matchesCompatibility,
  type CompatibilityFilter,
} from "@/lib/compatibility/recommendations";
import type { Component } from "@/types/domain";

export function CompatibilityResults({
  items,
  demo,
}: {
  items: Component[];
  demo: boolean;
}) {
  const draft = useManualDraft();
  const settings = useCompatibilitySettings();
  const [filter, setFilter] = useState<CompatibilityFilter>("all");
  const results = useMemo(
    () =>
      items.map((part) => ({
        part,
        candidate:
          filter === "all"
            ? undefined
            : compatibilityEngine.evaluateCandidate(
                { draft, ...settings },
                part,
              ),
      })),
    [draft, filter, items, settings],
  );
  const matches = results.filter(({ candidate }) =>
    matchesCompatibility(candidate, filter),
  );
  return (
    <>
      <label className="compatibility-catalog-filter">
        Draft compatibility for this page
        <select
          value={filter}
          onChange={(event) => {
            const choice = event.target.value;
            if (Object.hasOwn(compatibilityFilters, choice))
              setFilter(choice as CompatibilityFilter);
          }}
        >
          {Object.entries(compatibilityFilters).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {filter !== "all" && (
        <p className="muted" aria-live="polite">
          {matches.length} of {items.length} parts on this page match the draft
          filter.
        </p>
      )}
      <div className="catalog-result-grid">
        {matches.map(({ part, candidate }) => (
          <Card className="feature-card catalog-result" key={part.id}>
            <div className="catalog-card-top">
              <span className="catalog-category">
                {categoryLabels[part.kind]}
              </span>
              <SourceBadge part={part} />
            </div>
            <h2>
              <Link
                prefetch={false}
                href={`/catalog/${part.id}${demo ? "?source=demo" : ""}`}
              >
                {part.name}
              </Link>
            </h2>
            <p className="muted">
              {[part.manufacturer, part.model].filter(Boolean).join(" · ") ||
                "Manufacturer and model unknown"}
            </p>
            {part.source.mode === "external" && (
              <small className="muted">
                Snapshot from <SourceDate date={part.source.retrievedAt} />
              </small>
            )}
            {candidate && (
              <details>
                <summary>
                  {candidate.status === "verified"
                    ? "Verified applicable checks"
                    : candidate.status === "incompatible"
                      ? "Draft conflict"
                      : "Additional evidence needed"}
                </summary>
                {candidate.reason && <p>{candidate.reason}</p>}
                <ul>
                  {candidate.findings
                    .filter((item) => item.status !== "verified")
                    .slice(0, 6)
                    .map((item) => (
                      <li key={item.rule}>
                        {item.summary} {item.resolution}
                      </li>
                    ))}
                </ul>
              </details>
            )}
            <Link
              className="section-link"
              prefetch={false}
              href={`/catalog/${part.id}${demo ? "?source=demo" : ""}`}
              aria-label={`Specifications for ${part.name}`}
            >
              View specifications <ArrowRight size={15} />
            </Link>
          </Card>
        ))}
      </div>
    </>
  );
}
