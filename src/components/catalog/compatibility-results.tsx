"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useManualDraft,
  updateManualDraft,
} from "@/components/builder/draft-store";
import { useCompatibilitySettings } from "@/components/builder/compatibility-store";
import { categoryLabels } from "@/lib/catalog/categories";
import { keySpecs } from "@/lib/catalog/discovery";
import { compatibilityEngine } from "@/lib/compatibility/engine";
import {
  compatibilityFilters,
  matchesCompatibility,
  type CompatibilityFilter,
} from "@/lib/compatibility/recommendations";
import type { Component } from "@/types/domain";
import type { CatalogSearch } from "@/schemas/catalog";
import { useOwnerPricing } from "@/components/retailers/manual-pricing";
import { PartVisual } from "./part-visual";
import { ComparePart, CompareTray } from "./compare-selection";
import { BuildSummary } from "./build-summary";
import { CatalogPrice, catalogPrice } from "./catalog-price";

export function CompatibilityResults({
  items,
  demo,
  owner,
  query,
}: {
  items: Component[];
  demo: boolean;
  owner: boolean;
  query: CatalogSearch;
}) {
  const draft = useManualDraft();
  const settings = useCompatibilitySettings();
  const pricing = useOwnerPricing(owner && !demo);
  const [viewedAt] = useState(Date.now);
  const [filter, setFilter] = useState<CompatibilityFilter>("all");
  const [sort, setSort] = useState("");
  const [message, setMessage] = useState("");
  const rows = useMemo(
    () =>
      items.map((part) => ({
        part,
        candidate:
          draft.length || filter !== "all"
            ? compatibilityEngine.evaluateCandidate(
                { draft, ...settings },
                part,
                query.replace,
              )
            : undefined,
      })),
    [draft, filter, items, settings, query.replace],
  );
  const matches = rows
    .filter(({ candidate }) => matchesCompatibility(candidate, filter))
    .map((row) => ({
      ...row,
      price: catalogPrice(row.part.id, pricing, viewedAt),
    }));
  const canSort =
    matches.filter(({ price }) => price?.delivered != null).length > 1;
  if (canSort && sort)
    matches.sort((a, b) => {
      const left = a.price?.delivered,
        right = b.price?.delivered;
      if (left == null || right == null)
        return Number(left == null) - Number(right == null);
      return (left - right) * (sort === "asc" ? 1 : -1);
    });
  function add(part: Component) {
    const result = updateManualDraft(
      query.replace
        ? { type: "replace", id: query.replace, part }
        : { type: "add", part },
    );
    setMessage(result.error ?? `${part.name} added to your draft.`);
  }
  return (
    <>
      <div className="hardware-results-toolbar">
        <label className="compatibility-catalog-filter">
          Draft compatibility for this page
          <select
            value={filter}
            onChange={(event) => {
              const value = event.target.value;
              if (Object.hasOwn(compatibilityFilters, value))
                setFilter(value as CompatibilityFilter);
            }}
          >
            {Object.entries(compatibilityFilters).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {canSort && (
          <label>
            Known delivered prices on this page
            <select
              value={sort}
              onChange={({ target }) => setSort(target.value)}
            >
              <option value="">Catalog order</option>
              <option value="asc">Lowest first</option>
              <option value="desc">Highest first</option>
            </select>
          </label>
        )}
      </div>
      {filter !== "all" && (
        <p className="muted" aria-live="polite">
          {matches.length} of {items.length} parts on this page match the draft
          filter.
        </p>
      )}
      {message && (
        <p className="hardware-selection-notice" role="status">
          {message} <Link href="/builder/manual">View build</Link>
        </p>
      )}
      <BuildSummary pricing={pricing} />
      <ul
        className={`hardware-products hardware-products-${query.layout}`}
        aria-label="Hardware results"
      >
        {matches.map(({ part, candidate, price }) => {
          const params = new URLSearchParams();
          if (demo) params.set("source", "demo");
          if (query.replace) params.set("replace", query.replace);
          const href = `/catalog/${part.id}${params.size ? `?${params}` : ""}`;
          const locked = draft.some(
            ({ part: current, locked }) =>
              locked &&
              (query.replace
                ? current.id === query.replace
                : current.kind === part.kind &&
                  !["memory", "storage"].includes(part.kind)),
          );
          return (
            <li className="hardware-product" key={part.id}>
              <Link
                className="hardware-product-visual"
                prefetch={false}
                href={href}
                aria-label={`Specifications for ${part.name} · ${categoryLabels[part.kind]}`}
              >
                <PartVisual kind={part.kind} part={part} />
              </Link>
              <div className="hardware-product-body">
                <p className="hardware-product-brand">
                  {demo
                    ? "Demo fixture"
                    : part.manufacturer || categoryLabels[part.kind]}
                </p>
                <h2>
                  <Link prefetch={false} href={href}>
                    {part.name}
                  </Link>
                </h2>
                <p className="hardware-product-specs">
                  {keySpecs(part).join(" · ") || "Specifications incomplete"}
                </p>
                {candidate && (
                  <details className="hardware-fit">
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
                        .filter(({ status }) => status !== "verified")
                        .slice(0, 4)
                        .map((item) => (
                          <li key={item.rule}>{item.summary}</li>
                        ))}
                    </ul>
                  </details>
                )}
                <div className="hardware-purchase-strip">
                  <CatalogPrice price={price} />
                  {owner && !demo && (
                    <Link
                      prefetch={false}
                      className="section-link"
                      href={`/watchlist?part=${part.id}`}
                    >
                      Watch price <ArrowUpRight size={13} />
                    </Link>
                  )}
                </div>
                <div className="part-actions">
                  <Button
                    type="button"
                    size="sm"
                    disabled={locked}
                    onClick={() => add(part)}
                  >
                    <Plus size={15} />
                    {locked
                      ? "Build slot locked"
                      : query.pick === "replace"
                        ? "Replace"
                        : "Add to build"}
                  </Button>
                  {!demo && <ComparePart part={part} />}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {!matches.length && (
        <p className="hardware-empty" role="status">
          No parts on this page meet the selected checks.
        </p>
      )}
      <CompareTray />
    </>
  );
}
