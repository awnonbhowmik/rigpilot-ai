"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useManualDraft,
  updateManualDraft,
} from "@/features/builder/draft-store";
import { useCompatibilitySettings } from "@/features/compatibility/compatibility-store";
import { usePrivateBuild } from "@/features/owner/session";
import { categoryLabels } from "@/features/catalog/model/categories";
import { keySpecs } from "@/features/catalog/model/discovery";
import { variantFamily } from "@/features/catalog/model/variants";
import { productImage } from "@/lib/hardware/images";
import { builderRow, catalogURL } from "@/features/catalog/model/links";
import {
  pickerColumns,
  pickerSpecs,
} from "@/features/catalog/model/picker-specs";
import { quantityLimit } from "@/features/catalog/model/draft";
import {
  compatibilityEngine,
  type CandidateResult,
} from "@/features/compatibility/model/engine";
import {
  compatibilityFilters,
  matchesCompatibility,
  type CompatibilityFilter,
} from "@/features/compatibility/model/recommendations";
import type { Component } from "@/types/domain";
import type { CatalogSearch } from "@/schemas/catalog";
import { useOwnerPricing } from "@/features/shopping/manual-pricing";
import { PartVisual } from "./part-visual";
import { ComparePart, CompareTray } from "./compare-selection";
import { BuildSummary } from "./build-summary";
import { CatalogPrice, catalogPrice } from "./catalog-price";
import { VariantSelect } from "./variant-select";

function Fit({ candidate }: { candidate?: CandidateResult }) {
  if (!candidate) return <span className="muted">Fit unchecked</span>;
  const label =
    candidate.status === "verified"
      ? "Verified applicable checks"
      : candidate.status === "incompatible"
        ? "Draft conflict"
        : "Additional evidence needed";
  const findings = candidate.findings
    .filter(({ status }) => status !== "verified")
    .slice(0, 4);
  if (!findings.length && !candidate.reason) return <span>{label}</span>;
  return (
    <details className="hardware-fit">
      <summary>{label}</summary>
      {candidate.reason && <p>{candidate.reason}</p>}
      {!!findings.length && (
        <ul>
          {findings.map(({ rule, summary }) => (
            <li key={rule}>{summary}</li>
          ))}
        </ul>
      )}
    </details>
  );
}

export function CompatibilityResults({
  items,
  variants,
  demo,
  owner,
  query,
  benchmarkIds = [],
}: {
  items: Component[];
  variants?: Record<string, Component[]>;
  demo: boolean;
  owner: boolean;
  query: CatalogSearch;
  benchmarkIds?: string[];
}) {
  const router = useRouter();
  const draft = useManualDraft();
  const settings = useCompatibilitySettings();
  const { purchased } = usePrivateBuild();
  const pricing = useOwnerPricing(owner && !demo);
  const [viewedAt] = useState(Date.now);
  const [filter, setFilter] = useState<CompatibilityFilter>("all");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [sorting, setSorting] = useState<{
    column: string;
    descending: boolean;
  }>();
  const [message, setMessage] = useState("");
  const columns = pickerColumns(query.kind);
  const table = query.layout === "list";
  const rows = useMemo(() => {
    const candidateFor = (part: Component) =>
      compatibilityEngine.evaluateCandidate(
        { draft, ...settings },
        part,
        query.replace,
      );
    return items.flatMap((representative) => {
      const extra = variants?.[representative.id] ?? [];
      const family = extra.length ? variantFamily(representative) : undefined;
      const options = [representative, ...extra];
      const candidates =
        filter === "all"
          ? undefined
          : new Map(options.map((part) => [part.id, candidateFor(part)]));
      const available = candidates
        ? options.filter((part) =>
            matchesCompatibility(candidates.get(part.id), filter),
          )
        : options;
      if (!available.length) return [];
      const pictured =
        query.sort === "relevance" &&
        !query.name &&
        available.find((part) => productImage(part));
      const key = family?.key ?? representative.id;
      const part =
        available.find(({ id }) => id === selected[key]) ||
        pictured ||
        available[0];
      return [
        {
          key,
          part,
          family,
          available,
          specs: pickerSpecs(part),
          candidate:
            candidates?.get(part.id) ??
            (draft.length ? candidateFor(part) : undefined),
        },
      ];
    });
  }, [
    draft,
    filter,
    items,
    variants,
    settings,
    query.replace,
    query.sort,
    query.name,
    selected,
  ]);
  const matches = rows.map((row) => ({
    ...row,
    price: catalogPrice(row.part.id, pricing, viewedAt),
  }));
  if (sorting) {
    const index = columns.findIndex(([heading]) => heading === sorting.column);
    const sortValue = (row: (typeof matches)[number]) =>
      sorting.column === "Component"
        ? row.part.name
        : sorting.column === "Price"
          ? row.price?.delivered
          : row.specs[index]?.sort;
    matches.sort((left, right) => {
      const a = sortValue(left),
        b = sortValue(right);
      if (a == null || b == null) return Number(a == null) - Number(b == null);
      const order =
        typeof a === "number" && typeof b === "number"
          ? a - b
          : String(a).localeCompare(String(b));
      return sorting.descending ? -order : order;
    });
  }
  function sortHeading(column: string) {
    const selected = sorting?.column === column;
    const Icon = selected
      ? sorting.descending
        ? ArrowDown
        : ArrowUp
      : ArrowUpDown;
    return (
      <th
        scope="col"
        role="columnheader"
        aria-sort={
          selected
            ? sorting.descending
              ? "descending"
              : "ascending"
            : undefined
        }
        key={column}
      >
        <span className="picker-stacked-heading">{column}</span>
        <button
          type="button"
          aria-label={`Sort this page by ${column}`}
          onClick={() =>
            setSorting({
              column,
              descending: selected ? !sorting.descending : false,
            })
          }
        >
          {column}
          <Icon size={12} aria-hidden="true" />
        </button>
      </th>
    );
  }
  const target = draft.find(({ part }) => part.id === query.replace);
  const stale = query.pick === "replace" && !!query.replace && !target;
  const parts = matches.map(
    ({ key, part, family, available, specs, candidate, price }) => {
      const params = new URLSearchParams();
      if (demo) params.set("source", "demo");
      if (query.pick) params.set("pick", query.pick);
      if (query.pick && query.kind) params.set("from", catalogURL(query));
      if (query.replace) params.set("replace", query.replace);
      const href = `/catalog/${part.id}${params.size ? `?${params}` : ""}`;
      const current =
        target ??
        draft.find(
          (item) =>
            quantityLimit(part.kind) === 1 && item.part.kind === part.kind,
        );
      const bought = current && purchased.includes(current.part.id);
      const locked = current?.locked;
      const title = (
        <Link prefetch={false} href={href}>
          {part.name}
        </Link>
      );
      const visual = (
        <Link
          className={table ? "picker-thumb" : "hardware-product-visual"}
          prefetch={false}
          href={href}
        >
          <span className="sr-only">Specifications for {part.name}</span>
          <PartVisual part={part} kind={part.kind} compact={table} />
        </Link>
      );
      const manufacturer = demo
        ? "Demo fixture"
        : (part.manufacturer ?? categoryLabels[part.kind]);
      const variantSelector = family && available.length > 1 && (
        <VariantSelect
          family={family.title}
          options={available}
          current={part.id}
          onChange={(id) => {
            if (available.some((part) => part.id === id))
              setSelected((previous) => ({ ...previous, [key]: id }));
          }}
        />
      );
      const actions = (
        <div className="part-actions picker-actions">
          <Button
            type="button"
            size="sm"
            disabled={Boolean(locked || bought || stale)}
            onClick={() => {
              const result = updateManualDraft(
                query.replace
                  ? { type: "replace", id: query.replace, part }
                  : { type: "add", part },
              );
              if (result.error) return setMessage(result.error);
              if (query.pick) router.push(builderRow(part.kind));
              else setMessage(`${part.name} added to your draft.`);
            }}
          >
            <Plus size={14} />{" "}
            {bought
              ? "Purchased"
              : locked
                ? "Build slot locked"
                : query.pick === "replace"
                  ? "Replace"
                  : "Add to build"}
          </Button>
          {!demo && <ComparePart part={part} checkbox={table} />}
        </div>
      );
      if (!table)
        return (
          <li className="hardware-product" key={key}>
            {visual}
            <div className="hardware-product-body">
              <p className="hardware-product-brand">
                {family?.title ?? manufacturer}
              </p>
              <h2>{title}</h2>
              {variantSelector}
              <p className="hardware-product-specs">
                {keySpecs(part).join(" · ") || "Specifications incomplete"}
              </p>
              {candidate && <Fit candidate={candidate} />}
              <div className="hardware-purchase-strip">
                <CatalogPrice price={price} />
                {owner && !demo && (
                  <Link
                    className="section-link"
                    prefetch={false}
                    href={`/watchlist?part=${part.id}`}
                  >
                    Watch price <ArrowUpRight size={13} />
                  </Link>
                )}
              </div>
              {actions}
            </div>
          </li>
        );
      return (
        <tr role="row" key={key}>
          <th scope="row" role="rowheader">
            <div className="picker-product">
              {visual}
              <div>
                <small>{family?.title ?? manufacturer}</small>
                {title}
                {variantSelector}
              </div>
            </div>
          </th>
          {columns.map(([heading], index) => (
            <td role="cell" key={heading}>
              <dl className="picker-specs">
                {specs[index]?.entries.map(({ label, value }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </td>
          ))}
          {!query.kind && (
            <td role="cell">
              <p className="muted">
                {keySpecs(part).join(" · ") || "Specifications incomplete"}
              </p>
            </td>
          )}
          <td role="cell">
            <Fit candidate={candidate} />
            {benchmarkIds.includes(part.id) && (
              <small className="picker-benchmark">Blender evidence</small>
            )}
          </td>
          <td role="cell">
            <CatalogPrice price={price} />
          </td>
          <td role="cell">{actions}</td>
        </tr>
      );
    },
  );
  return (
    <>
      {target && (
        <p className="hardware-selection-notice">
          Replacing <strong>{target.part.name}</strong>
        </p>
      )}
      {stale && (
        <p role="status">
          This component is no longer selected.{" "}
          <Link href="/builder/manual">Return to your build</Link> to choose a
          row.
        </p>
      )}
      <div className="hardware-results-toolbar">
        <label className="compatibility-catalog-filter">
          Draft compatibility for this page
          <select
            value={filter}
            onChange={({ target }) => {
              if (Object.hasOwn(compatibilityFilters, target.value))
                setFilter(target.value as CompatibilityFilter);
            }}
          >
            {Object.entries(compatibilityFilters).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {table && (
          <label className="picker-mobile-sort">
            Sort this page
            <select
              value={
                sorting
                  ? `${sorting.column}|${sorting.descending ? "desc" : "asc"}`
                  : ""
              }
              onChange={({ target }) => {
                const [column, direction] = target.value.split("|");
                setSorting(
                  column
                    ? { column, descending: direction === "desc" }
                    : undefined,
                );
              }}
            >
              <option value="">Catalog order</option>
              {[
                "Component",
                ...columns.map(([heading]) => heading),
                "Price",
              ].flatMap((name) => [
                <option key={`${name}-asc`} value={`${name}|asc`}>
                  {name} ascending
                </option>,
                <option key={`${name}-desc`} value={`${name}|desc`}>
                  {name} descending
                </option>,
              ])}
            </select>
          </label>
        )}
        {!table &&
          matches.filter(({ price }) => price?.delivered != null).length >
            1 && (
            <label>
              Known delivered prices on this page
              <select
                value={
                  sorting?.column === "Price"
                    ? sorting.descending
                      ? "desc"
                      : "asc"
                    : ""
                }
                onChange={({ target }) =>
                  setSorting(
                    target.value
                      ? { column: "Price", descending: target.value === "desc" }
                      : undefined,
                  )
                }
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
          {demo
            ? `${matches.length} of ${items.length} parts on this page match the draft filter.`
            : `${matches.length} of ${items.length} listings on this page include a matching variant.`}
        </p>
      )}
      {message && (
        <p className="hardware-selection-notice" role="status">
          {message} <Link href="/builder/manual">View build</Link>
        </p>
      )}
      <BuildSummary pricing={pricing} />
      {table && parts.length ? (
        <table
          className="picker-table"
          role="table"
          aria-label={`${query.kind ? categoryLabels[query.kind] : "Hardware"} selection`}
        >
          <thead role="rowgroup">
            <tr role="row">
              {sortHeading("Component")}
              {columns.map(([heading]) => sortHeading(heading))}
              {!query.kind && <th scope="col">Key specifications</th>}
              <th scope="col" role="columnheader">
                Build fit
              </th>
              {sortHeading("Price")}
              <th scope="col" role="columnheader">
                Actions
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">{parts}</tbody>
        </table>
      ) : !table ? (
        <ul
          className="hardware-products hardware-products-grid"
          aria-label="Hardware results"
        >
          {parts}
        </ul>
      ) : null}
      {!matches.length && (
        <p className="hardware-empty" role="status">
          No parts on this page meet the selected checks.
        </p>
      )}
      <CompareTray />
    </>
  );
}
