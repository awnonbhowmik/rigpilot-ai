"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  componentKinds,
  categoryLabels,
} from "@/features/catalog/model/categories";
import {
  capacityField,
  categoryNames,
  facetsFor,
} from "@/features/catalog/model/discovery";
import { catalogURL } from "@/features/catalog/model/links";
import { parseCatalogSearch, type CatalogSearch } from "@/schemas/catalog";
import { Button } from "@/components/ui/button";

type Props = {
  query: CatalogSearch;
  manufacturers: string[];
  options: Record<string, string[]>;
  cohorts: { id: string; label: string }[];
};
type Way = "search" | "facets";

function submission(
  event: FormEvent<HTMLFormElement>,
  query: CatalogSearch,
  way: Way,
) {
  event.preventDefault();
  const params = new URLSearchParams();
  if (way === "search") {
    const previous = new URL(catalogURL(query), "https://rigpilot.invalid");
    previous.searchParams.forEach((value, key) => params.append(key, value));
    if (query.kind) params.set("kind", query.kind);
    params.set("sort", query.sort);
  } else {
    for (const key of [
      "source",
      "layout",
      "pick",
      "replace",
      "name",
    ] as const) {
      if (query[key]) params.set(key, query[key]);
    }
  }
  params.delete("page");
  const form = new FormData(event.currentTarget);
  if (way === "search") params.delete("name");
  for (const [key, value] of form)
    if (typeof value === "string" && value.trim()) params.append(key, value);
  return parseCatalogSearch(params);
}
export function CatalogSearchBox({ query }: { query: CatalogSearch }) {
  const router = useRouter();
  const [value, setValue] = useState(query.name);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  useEffect(() => {
    if (
      query.source === "demo" ||
      value.trim().length < 3 ||
      value === query.name
    )
      return;
    const controller = new AbortController();
    const params = new URLSearchParams({ name: value });
    if (query.kind) params.set("kind", query.kind);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/catalog/suggestions?${params}`, {
          signal: controller.signal,
        });
        if (response.ok && !controller.signal.aborted)
          setSuggestions((await response.json()).names);
      } catch {
        // Search submission is independent of optional suggestions.
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query.kind, query.name, query.source, value]);
  return (
    <form
      className="hardware-search"
      action="/catalog"
      onSubmit={(event) => {
        const result = submission(event, query, "search");
        if (result.success) router.push(catalogURL(result.data));
      }}
    >
      <label className="sr-only" htmlFor="catalog-query">
        Search parts
      </label>
      <Search aria-hidden="true" size={20} />
      <input
        id="catalog-query"
        name="name"
        type="search"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setSuggestions([]);
        }}
        list="hardware-search-suggestions"
        placeholder="Search model or part number"
        maxLength={80}
      />
      <datalist id="hardware-search-suggestions">
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <Button type="submit">Search</Button>
    </form>
  );
}
function FilterForm({
  query,
  manufacturers,
  options,
  cohorts,
  close,
}: Props & { close?: () => void }) {
  const router = useRouter();
  const [kind, setKind] = useState(query.kind);
  const [error, setError] = useState("");
  const [sort, setSort] = useState(query.sort);
  return (
    <form
      className="hardware-filter-form"
      action="/catalog"
      onSubmit={(event) => {
        const result = submission(event, query, "facets");
        if (!result.success) {
          setError(result.error.issues[0]?.message ?? "Review the filters.");
          return;
        }
        setError("");
        close?.();
        router.push(catalogURL(result.data));
      }}
    >
      {query.pick && kind && <input type="hidden" name="kind" value={kind} />}
      <label>
        Category
        <select
          name="kind"
          disabled={!!query.pick}
          value={kind ?? ""}
          onChange={(event) => {
            setKind(componentKinds.find((item) => item === event.target.value));
            if (sort === "benchmark") setSort("relevance");
          }}
        >
          <option value="">All categories</option>
          {componentKinds.map((item) => (
            <option value={item} key={item}>
              {categoryNames[item]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Manufacturer
        <select name="manufacturer" defaultValue={query.manufacturer}>
          <option value="">All manufacturers</option>
          {[
            ...new Set([
              ...manufacturers,
              ...(query.manufacturer ? [query.manufacturer] : []),
            ]),
          ].map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label>
        Sort
        <select
          name="sort"
          value={sort}
          onChange={(event) =>
            setSort(event.target.value as CatalogSearch["sort"])
          }
        >
          <option value="relevance">Relevance</option>
          <option value="manufacturer">Manufacturer</option>
          <option value="name">Name A–Z</option>
          <option value="name-desc">Name Z–A</option>
          <option value="release">Release year</option>
          {kind && capacityField[kind] && (
            <option value="capacity">
              {facetsFor(kind).find(({ key }) => key === capacityField[kind])
                ?.label ?? categoryLabels[kind]}{" "}
              · highest first
            </option>
          )}
          {kind === query.kind && cohorts.length > 0 && (
            <option value="benchmark">Comparable benchmark</option>
          )}
        </select>
      </label>
      {sort === "benchmark" && (
        <label>
          Benchmark cohort
          <select name="cohort" required defaultValue={query.cohort ?? ""}>
            <option value="">Choose one test</option>
            {cohorts.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <details className="hardware-facets" open={Boolean(kind)}>
        <summary>Specifications and variants</summary>
        <div className="hardware-facet-fields">
          {facetsFor(kind).map(({ key, label, type }) => {
            const current =
              kind === query.kind ? query.filters[key] : undefined;
            const choices = [
              ...new Set([...(options[key] ?? []), ...(current?.values ?? [])]),
            ];
            if (type === "number")
              return (
                <fieldset key={key}>
                  <legend>{label}</legend>
                  <div className="hardware-range">
                    <input
                      aria-label={`Minimum ${label}`}
                      name={`min-${key}`}
                      type="number"
                      min={0}
                      max={10000000}
                      step="any"
                      defaultValue={current?.min}
                      placeholder="Min"
                    />
                    <input
                      aria-label={`Maximum ${label}`}
                      name={`max-${key}`}
                      type="number"
                      min={0}
                      max={10000000}
                      step="any"
                      defaultValue={current?.max}
                      placeholder="Max"
                    />
                  </div>
                </fieldset>
              );
            if (key === "manufacturer") return null;
            if (type === "boolean")
              return (
                <label key={key}>
                  {label}
                  <select
                    name={`f-${key}`}
                    defaultValue={current?.values?.[0] ?? ""}
                  >
                    <option value="">Any</option>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                </label>
              );
            return choices.length ? (
              <label key={key}>
                {label}
                <select
                  name={`f-${key}`}
                  multiple
                  size={Math.min(4, Math.max(2, choices.length))}
                  defaultValue={current?.values ?? []}
                >
                  {choices.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label key={key}>
                {label}
                <input
                  name={`f-${key}`}
                  maxLength={80}
                  defaultValue={current?.values?.[0]}
                />
              </label>
            );
          })}
          {manufacturers.length > 1 && (
            <label>
              Multiple manufacturers
              <select
                name="f-manufacturer"
                multiple
                size={3}
                defaultValue={query.filters.manufacturer?.values ?? []}
              >
                {[
                  ...new Set([
                    ...manufacturers,
                    ...(query.filters.manufacturer?.values ?? []),
                  ]),
                ].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </details>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <Button type="submit">
        <SlidersHorizontal size={16} /> Apply filters
      </Button>
    </form>
  );
}

export function CatalogFilters(props: Props) {
  const drawer = useRef<HTMLDialogElement>(null);
  return (
    <>
      <aside className="hardware-filter-rail" aria-label="Hardware filters">
        <h2>Filters</h2>
        <FilterForm {...props} />
      </aside>
      <div className="hardware-mobile-filter">
        <Button
          type="button"
          variant="outline"
          onClick={() => drawer.current?.showModal()}
        >
          <SlidersHorizontal size={17} /> Filters
        </Button>
        <dialog
          ref={drawer}
          aria-labelledby="hardware-mobile-filter-title"
          className="hardware-filter-drawer"
        >
          <header>
            <h2 id="hardware-mobile-filter-title">Filters</h2>
            <Button
              type="button"
              aria-label="Close filters"
              variant="ghost"
              size="icon"
              onClick={() => drawer.current?.close()}
            >
              <X size={21} />
            </Button>
          </header>
          <FilterForm {...props} close={() => drawer.current?.close()} />
        </dialog>
      </div>
    </>
  );
}
