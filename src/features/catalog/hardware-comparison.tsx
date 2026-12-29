"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useManualDraft } from "@/features/builder/draft-store";
import { useCompatibilitySettings } from "@/features/compatibility/compatibility-store";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { facetValue, facetsFor } from "@/features/catalog/model/discovery";
import { pickerSpecs } from "@/features/catalog/model/picker-specs";
import {
  benchmarkLabel,
  ratePerDollar,
} from "@/features/performance/model/comparison";
import type { Benchmark, Component } from "@/types/domain";
import { useOwnerPricing } from "@/features/shopping/manual-pricing";
import { formatCents } from "@/lib/validation/money";
import { PartVisual } from "./part-visual";
import { catalogPrice } from "./catalog-price";

const show = (value: unknown) =>
  typeof value === "boolean"
    ? value
      ? "Yes"
      : "No"
    : Array.isArray(value)
      ? [...new Set(value)].join(", ") || "Unknown"
      : typeof value === "string" || typeof value === "number"
        ? String(value)
        : "Unknown";

export function HardwareComparison({
  parts,
  owner,
  cohorts,
}: {
  parts: Component[];
  owner: boolean;
  cohorts: { id: string; label: string; records: Benchmark[] }[];
}) {
  const [cohortId, selectCohort] = useState(cohorts[0]?.id ?? "");
  const [differences, setDifferences] = useState(false);
  const [viewedAt] = useState(Date.now);
  const draft = useManualDraft();
  const settings = useCompatibilitySettings();
  const pricing = useOwnerPricing(owner);
  const cohort = cohorts.find(({ id }) => id === cohortId);
  const evidence = parts.map(({ id }) =>
    cohort?.records.find(({ componentId }) => id === componentId),
  );
  const offers = parts.map(({ id }) => catalogPrice(id, pricing, viewedAt));
  const orderedSpecs = parts.map(
    (part) =>
      new Map(
        pickerSpecs(part).flatMap(({ entries }) =>
          entries.map(({ label, value }) => [label, value]),
        ),
      ),
  );
  const facets = facetsFor(parts[0].kind);
  const rows = [
    ...facets.map(({ key, label }) => ({
      label,
      values: parts.map((part) => show(facetValue(part, key))),
    })),
    ...[...new Set(orderedSpecs.flatMap((entries) => [...entries.keys()]))]
      .filter((label) => !facets.some((facet) => facet.label === label))
      .map((label) => ({
        label,
        values: orderedSpecs.map((entries) => entries.get(label) ?? "Unknown"),
      })),
    {
      label: "Published part numbers",
      values: parts.map((part) => show(part.modelNumbers)),
    },
    {
      label: "Dimensions (length × width × height)",
      values: parts.map((part) =>
        "dimensions" in part && part.dimensions
          ? [
              part.dimensions.lengthMm,
              part.dimensions.widthMm,
              part.dimensions.heightMm,
            ]
              .map((v) => (v === undefined ? "Unknown" : `${v} mm`))
              .join(" × ")
          : "Unknown",
      ),
    },
    {
      label: "Draft fit",
      values: parts.map((part) =>
        draft.length
          ? compatibilityEngine
              .evaluateCandidate({ draft, ...settings }, part)
              .status.replaceAll("-", " ")
          : "Choose draft parts first",
      ),
    },
    {
      label: "Item price",
      values: offers.map((item) =>
        item
          ? `${formatCents(item.offer.priceCents)} · ${item.offer.source.mode === "user" ? "Owner entered" : "Saved quote"}`
          : "Unchecked",
      ),
    },
    {
      label: "Shipping",
      values: offers.map((item) =>
        item?.shipping == null ? "Unknown" : formatCents(item.shipping),
      ),
    },
    {
      label: "Known delivered price before tax",
      values: offers.map((item) =>
        item?.delivered == null ? "Unknown" : formatCents(item.delivered),
      ),
    },
    {
      label: "Comparable benchmark median",
      values: evidence.map((item) =>
        item
          ? `${item.score.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${item.unit} · n=${item.evidence?.distribution.count ?? "?"}`
          : "Unavailable",
      ),
    },
    {
      label: "Benchmark units per delivered dollar",
      values: evidence.map((item, index) => {
        const value = item && ratePerDollar(item, offers[index]?.delivered);
        return value === undefined ? "Unavailable" : value.toFixed(3);
      }),
    },
  ];
  const comparableRows = differences
    ? rows.filter((row) => new Set(row.values).size > 1)
    : rows;
  return (
    <div className="hardware-comparison">
      <div className="hardware-comparison-tools">
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={differences}
            onChange={({ target }) => setDifferences(target.checked)}
          />{" "}
          Show differences only
        </label>
        {cohorts.length > 0 && (
          <label>
            Benchmark cohort
            <select
              value={cohortId}
              onChange={({ target }) => selectCohort(target.value)}
            >
              {cohorts.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {cohort && (
        <p className="muted">
          {benchmarkLabel(cohort.records[0])}. Community results are scoped to
          this test and hardware identity.
        </p>
      )}
      <div
        className="optimizer-table-wrap"
        tabIndex={0}
        role="region"
        aria-label="Scrollable component comparison"
      >
        <table className="optimizer-table hardware-comparison-table">
          <caption>Specifications, draft fit and purchasing evidence</caption>
          <thead>
            <tr>
              <th scope="col">Property</th>
              {parts.map((part) => (
                <th scope="col" key={part.id}>
                  <PartVisual kind={part.kind} part={part} compact />
                  <Link href={`/catalog/${part.id}`}>{part.name}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {comparableRows.map(({ label, values }) => (
              <tr
                key={label}
                className={
                  new Set(values).size > 1 ? "hardware-difference" : undefined
                }
              >
                <th scope="row">{label}</th>
                {values.map((value, i) => (
                  <td key={parts[i].id}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">
        Highlighted rows show differences. Check your draft requirements before
        choosing a replacement.
      </p>
      <Button asChild variant="outline">
        <Link href="/upgrade">Review upgrade implications</Link>
      </Button>
    </div>
  );
}
