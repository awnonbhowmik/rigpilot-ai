"use client";

import Link from "next/link";
import { useState } from "react";
import { catalogURL } from "@/features/catalog/model/links";
import type { CompatibilityContext } from "@/features/compatibility/model/context";
import {
  alternativeCriteria,
  reviewAlternatives,
  type AlternativeCriterion,
} from "@/features/shopping/model/alternatives";
import { keySpecs } from "@/features/catalog/model/discovery";
import { formatCents } from "@/lib/validation/money";
import type { RetailerResult } from "@/schemas/retailer";
import type { Benchmark, Component, UserPreferences } from "@/types/domain";
import { Button } from "@/components/ui/button";

export function ShoppingAlternatives({
  part,
  context,
  offers,
  prefs,
  owned,
  inventoryParts,
  now,
}: {
  part: Component;
  context: CompatibilityContext;
  offers: RetailerResult[];
  prefs: UserPreferences;
  owned: ReadonlyMap<string, number>;
  now: number;
  inventoryParts: Component[];
}) {
  const [criterion, setCriterion] = useState<AlternativeCriterion>("evidence");
  const [pool, setPool] = useState<{
    candidates: Component[];
    records: Benchmark[];
  }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function calculate() {
    setBusy(true);
    setError("");
    try {
      const [catalog, benchmarks] = await Promise.all([
        import("@/features/catalog/model/optimizer-pool"),
        import("@/features/performance/model/bundled").then(
          ({ bundledBenchmarks }) => bundledBenchmarks(),
        ),
      ]);
      const candidates = [
        ...new Map(
          [...catalog.optimizerParts, ...inventoryParts].map((item) => [
            item.id,
            item,
          ]),
        ).values(),
      ];
      setPool({ candidates, records: benchmarks });
    } catch {
      setError("Alternative evidence could not be loaded.");
    } finally {
      setBusy(false);
    }
  }
  const results =
    pool &&
    reviewAlternatives({
      context,
      selected: part,
      ...pool,
      offers,
      prefs,
      owned,
      now,
      criterion,
    });
  return (
    <details>
      <summary>Review alternatives</summary>
      <div className="draft-controls">
        <label>
          Compare by{" "}
          <select
            value={criterion}
            onChange={(event) =>
              setCriterion(event.target.value as AlternativeCriterion)
            }
          >
            {Object.entries(alternativeCriteria).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {!pool && (
          <Button
            size="sm"
            variant="outline"
            type="button"
            disabled={busy}
            onClick={calculate}
          >
            {busy ? "Loading…" : "Find alternatives"}
          </Button>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {results && !results.length && (
        <p>
          No candidate in the reviewed shortlist meets this comparison with the
          available evidence.
        </p>
      )}
      {results && results.length > 0 && (
        <ul className="record-list">
          {results.map(
            ({
              part: alternate,
              priceDelta,
              comparable,
              fit,
              watts,
              count,
              use,
            }) => (
              <li key={alternate.id}>
                <strong>
                  <Link href={`/catalog/${alternate.id}`}>
                    {alternate.name}
                  </Link>
                </strong>
                <p>
                  {keySpecs(alternate).slice(0, 4).join(" · ")} ·{" "}
                  {fit.status === "verified"
                    ? "Verified for applicable checks"
                    : "Fit still needs evidence"}
                </p>
                <small>
                  {priceDelta === undefined
                    ? "Comparable delivered prices unavailable"
                    : `Delivered difference before tax ${priceDelta >= 0 ? "+" : "−"}${formatCents(Math.abs(priceDelta))}`}
                  {watts !== undefined && ` · Rated ${watts} W`}
                  {count !== undefined &&
                    ` · ${count} reviewed active displays`}
                  {use > 0 && ` · ${use} in available inventory`}
                </small>
                {comparable && (
                  <p>
                    {comparable.percentage.toFixed(1)}% change ·{" "}
                    {comparable.label}
                  </p>
                )}
                {fit.findings
                  .filter(({ blocksCompletion }) => blocksCompletion)
                  .slice(0, 2)
                  .map(({ rule, title, resolution }) => (
                    <p className="muted" key={rule}>
                      {title}. {resolution}
                    </p>
                  ))}
                <Link
                  href={`/catalog/compare?parts=${part.id},${alternate.id}`}
                >
                  Compare specifications
                </Link>
              </li>
            ),
          )}
        </ul>
      )}
      <Link
        href={catalogURL({
          kind: part.kind,
          pick: "replace",
          replace: part.id,
        })}
      >
        Open exact replacement picker
      </Link>
    </details>
  );
}
